import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertNotePackageSchema, insertChatMessageSchema, insertUserSchema, insertPendingNoteSchema, loginSchema, registerSchema, SUBJECTS } from "@shared/schema";
import multer from "multer";
import path from "path";
import fs from "fs";
import { Client, GatewayIntentBits, TextChannel, AttachmentBuilder, ButtonBuilder, ButtonStyle, ActionRowBuilder, ComponentType } from "discord.js";
import express from "express";
import bcrypt from "bcrypt";
import cookieParser from "cookie-parser";

// Configure Discord Bot
const DISCORD_BOT_TOKEN = "MTQwMDI1NzMwOTkyMTI0NzM0NA.GC06qQ.ounq0M3xuKLss8CRYQtunmsfT8kc3Svhja1vuM";
const DISCORD_STORAGE_CHANNEL_ID = "1352654906481311756"; // Storage channel
const DISCORD_USERS_CHANNEL_ID = "1407493079849504861"; // User registration channel
const DISCORD_APPROVAL_CHANNEL_ID = "1352821942306078741"; // Approval channel

const discordClient = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

discordClient.login(DISCORD_BOT_TOKEN).catch(console.error);

discordClient.on('ready', async () => {
  console.log(`Discord bot logged in as ${discordClient.user?.tag}`);
  await syncNotesFromDiscord();
});

discordClient.on('error', console.error);

// Handle approval/rejection button interactions
discordClient.on('interactionCreate', async interaction => {
  if (!interaction.isButton()) return;
  
  const { customId, message } = interaction;
  
  if (customId === 'approve_note' || customId === 'reject_note') {
    try {
      // Find the pending note by Discord message ID
      const pendingNotes = await storage.getPendingNotes();
      const pendingNote = pendingNotes.find(note => note.discordMessageId === message.id);
      
      if (!pendingNote) {
        await interaction.reply({ content: 'Pending note not found in database.', ephemeral: true });
        return;
      }
      
      if (customId === 'approve_note') {
        // Move to storage channel and create approved note package
        const storageChannel = await discordClient.channels.fetch(DISCORD_STORAGE_CHANNEL_ID) as TextChannel;
        if (!storageChannel) {
          await interaction.reply({ content: 'Storage channel not accessible.', ephemeral: true });
          return;
        }
        
        // Copy attachments to storage channel
        const attachments = Array.from(message.attachments.values());
        const attachmentBuilders = [];
        
        for (const attachment of attachments) {
          const response = await fetch(attachment.url);
          const buffer = await response.arrayBuffer();
          attachmentBuilders.push(new AttachmentBuilder(Buffer.from(buffer), { name: attachment.name }));
        }
        
        const storageMessage = await storageChannel.send({
          content: `**Approved Note Package**\n📚 **Title:** ${pendingNote.title}\n📖 **Subject:** ${pendingNote.subject}\n👤 **Author:** ${pendingNote.authorName}\n📁 **Files:** ${attachments.length} files\n📊 **Total Size:** ${attachments.reduce((sum, att) => sum + att.size, 0) / 1024 / 1024} MB\n⏰ **Approved:** ${new Date().toLocaleString()}\n\n**Description:** ${pendingNote.description || 'None'}`,
          files: attachmentBuilders
        });
        
        // Create approved note package
        const approvedNoteData = {
          title: pendingNote.title,
          description: pendingNote.description,
          subject: pendingNote.subject,
          authorId: pendingNote.authorId,
          authorName: pendingNote.authorName,
          files: [`/api/files/${storageMessage.id}`],
          previewImage: `/api/files/${storageMessage.id}`,
          isApproved: true,
          approvalDiscordMessageId: storageMessage.id
        };
        
        await storage.createNotePackage(approvedNoteData, pendingNote.createdAt);
        
        // Remove from pending
        await storage.deletePendingNote(pendingNote.id);
        
        // Update the approval message
        const updatedContent = message.content + `\n\n✅ **APPROVED** by ${interaction.user.username} at ${new Date().toLocaleString()}`;
        await message.edit({ 
          content: updatedContent, 
          components: [] // Remove buttons
        });
        
        await interaction.reply({ content: '✅ Note package approved and published!', ephemeral: true });
        
      } else if (customId === 'reject_note') {
        // Remove from pending
        await storage.deletePendingNote(pendingNote.id);
        
        // Update the approval message
        const updatedContent = message.content + `\n\n❌ **REJECTED** by ${interaction.user.username} at ${new Date().toLocaleString()}`;
        await message.edit({ 
          content: updatedContent, 
          components: [] // Remove buttons
        });
        
        await interaction.reply({ content: '❌ Note package rejected and removed from pending.', ephemeral: true });
      }
      
    } catch (error) {
      console.error('Approval interaction error:', error);
      await interaction.reply({ content: 'An error occurred while processing the approval.', ephemeral: true });
    }
  }
});

// Function to sync note packages from Discord messages
async function syncNotesFromDiscord() {
  try {
    console.log('Syncing note packages from Discord...');
    
    const channel = await discordClient.channels.fetch(DISCORD_STORAGE_CHANNEL_ID) as TextChannel;
    if (!channel) {
      console.error('Discord channel not found for syncing');
      return;
    }

    // Fetch all messages from the channel
    const messages: any[] = [];
    let lastMessageId: string | undefined;
    
    while (true) {
      const fetchedMessages = await channel.messages.fetch({
        limit: 100,
        before: lastMessageId,
      });
      
      if (fetchedMessages.size === 0) break;
      
      messages.push(...Array.from(fetchedMessages.values()));
      lastMessageId = fetchedMessages.last()?.id;
    }

    // Group messages by note package (messages with same title)
    const notePackageGroups = new Map<string, any[]>();
    
    for (const message of messages) {
      if (message.content.includes('**Note Upload**') && message.attachments.size > 0) {
        // Parse the message content to extract note package info
        const titleMatch = message.content.match(/\*\*Title:\*\* (.+)/);
        const subjectMatch = message.content.match(/\*\*Subject:\*\* (.+)/);
        const authorMatch = message.content.match(/\*\*Author:\*\* (.+)/);
        const fileMatch = message.content.match(/\*\*File:\*\* (.+)/);
        
        if (titleMatch && subjectMatch && authorMatch) {
          const title = titleMatch[1].trim();
          const subject = subjectMatch[1].trim();
          const author = authorMatch[1].trim();
          const fileName = fileMatch ? fileMatch[1].trim() : 'file';
          
          const key = `${title}-${subject}-${author}`;
          
          if (!notePackageGroups.has(key)) {
            notePackageGroups.set(key, []);
          }
          
          notePackageGroups.get(key)?.push({
            messageId: message.id,
            title,
            subject: subject.toLowerCase(),
            authorName: author,
            fileName,
            createdAt: message.createdAt,
            url: `/api/files/${message.id}`
          });
        }
      }
    }

    // Skip syncing old Discord messages since they were created before authentication system
    // These messages don't have author_id which is now required
    console.log(`Found ${notePackageGroups.size} legacy note packages in Discord, but skipping sync since they were created before authentication system.`);
  } catch (error) {
    console.error('Error syncing from Discord:', error);
  }
}

// Configure multer for memory storage (since we're sending to Discord)
const storage_multer = multer.memoryStorage();

const upload = multer({ 
  storage: storage_multer,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
    files: 10 // Max 10 files
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|gif|pdf/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    
    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Only images and PDFs are allowed'));
    }
  }
});

// Authentication middleware
function requireAuth(req: any, res: any, next: any) {
  const sessionId = req.cookies.sessionId;
  if (!sessionId) {
    return res.status(401).json({ message: 'Authentication required' });
  }
  
  storage.getSessionById(sessionId).then(session => {
    if (!session) {
      return res.status(401).json({ message: 'Invalid session' });
    }
    
    storage.getUserById(session.userId).then(user => {
      if (!user) {
        return res.status(401).json({ message: 'User not found' });
      }
      
      req.user = user;
      req.sessionId = sessionId;
      next();
    });
  }).catch(err => {
    console.error('Auth middleware error:', err);
    return res.status(500).json({ message: 'Authentication error' });
  });
}

// Admin middleware
function requireAdmin(req: any, res: any, next: any) {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}

export async function registerRoutes(app: Express): Promise<Server> {
  app.use(cookieParser());
  
  // Create admin user on startup
  setTimeout(async () => {
    try {
      const adminEmail = "mohamedeltanekhy51@gmail.com";
      const existingAdmin = await storage.getUserByEmail(adminEmail);
      if (!existingAdmin) {
        const hashedPassword = await bcrypt.hash("Mahmoud123!", 10);
        await storage.createUser({
          name: "Mohamed Admin",
          email: adminEmail,
          password: hashedPassword,
          isAdmin: true
        });
        console.log('Admin user created');
      }
    } catch (error) {
      console.error('Error creating admin user:', error);
    }
  }, 2000);
  
  // Authentication endpoints
  app.post('/api/register', async (req, res) => {
    try {
      const validatedData = registerSchema.parse(req.body);
      
      // Check if user already exists
      const existingUser = await storage.getUserByEmail(validatedData.email);
      if (existingUser) {
        return res.status(400).json({ message: 'Email already registered' });
      }
      
      // Hash password
      const hashedPassword = await bcrypt.hash(validatedData.password, 10);
      
      // Create user
      const user = await storage.createUser({
        ...validatedData,
        password: hashedPassword,
        isAdmin: false
      });
      
      // Store user info in Discord
      try {
        const usersChannel = await discordClient.channels.fetch(DISCORD_USERS_CHANNEL_ID) as TextChannel;
        if (usersChannel) {
          const message = await usersChannel.send({
            content: `**New User Registration**\n👤 **Name:** ${user.name}\n📧 **Email:** ${user.email}\n🆔 **User ID:** ${user.id}\n⏰ **Registered:** ${new Date().toLocaleString()}`
          });
          
          // Update user with Discord message ID
          await storage.updateUser(user.id, { discordMessageId: message.id });
        }
      } catch (discordError) {
        console.error('Discord registration error:', discordError);
      }
      
      // Create session
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
      
      await storage.createSession({
        id: sessionId,
        userId: user.id,
        expiresAt
      });
      
      // Set session cookie
      res.cookie('sessionId', sessionId, {
        httpOnly: true,
        secure: false, // Set to true in production
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      
      const { password, ...userWithoutPassword } = user;
      res.status(201).json({ user: userWithoutPassword });
    } catch (error) {
      console.error('Registration error:', error);
      res.status(400).json({ message: error instanceof Error ? error.message : 'Registration failed' });
    }
  });
  
  app.post('/api/login', async (req, res) => {
    try {
      const validatedData = loginSchema.parse(req.body);
      
      // Find user
      const user = await storage.getUserByEmail(validatedData.email);
      if (!user) {
        return res.status(401).json({ message: 'Invalid email or password' });
      }
      
      // Check password
      const isValidPassword = await bcrypt.compare(validatedData.password, user.password);
      if (!isValidPassword) {
        return res.status(401).json({ message: 'Invalid email or password' });
      }
      
      // Create session
      const sessionId = randomUUID();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
      
      await storage.createSession({
        id: sessionId,
        userId: user.id,
        expiresAt
      });
      
      // Set session cookie
      res.cookie('sessionId', sessionId, {
        httpOnly: true,
        secure: false, // Set to true in production
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });
      
      const { password, ...userWithoutPassword } = user;
      res.json({ user: userWithoutPassword });
    } catch (error) {
      console.error('Login error:', error);
      res.status(400).json({ message: error instanceof Error ? error.message : 'Login failed' });
    }
  });
  
  app.post('/api/logout', requireAuth, async (req: any, res) => {
    try {
      await storage.deleteSession(req.sessionId);
      res.clearCookie('sessionId');
      res.json({ message: 'Logged out successfully' });
    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({ message: 'Logout failed' });
    }
  });
  
  app.get('/api/user', requireAuth, async (req: any, res) => {
    const { password, ...userWithoutPassword } = req.user;
    res.json({ user: userWithoutPassword });
  });
  
  // Manual sync endpoint (optional, for testing)
  app.post('/api/sync-discord', async (req, res) => {
    try {
      await syncNotesFromDiscord();
      res.json({ message: 'Sync completed successfully' });
    } catch (error) {
      console.error('Manual sync error:', error);
      res.status(500).json({ message: 'Sync failed' });
    }
  });
  
  // Get all note packages with optional filtering (only approved packages for regular users)
  app.get("/api/note-packages", async (req, res) => {
    try {
      const { subject, sortBy } = req.query;
      const packages = await storage.getNotePackages(
        subject as string, 
        sortBy as 'newest' | 'oldest',
        true // Only approved packages
      );
      res.json(packages);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch note packages" });
    }
  });

  // Get specific note package
  app.get("/api/note-packages/:id", async (req, res) => {
    try {
      const notePackage = await storage.getNotePackageById(req.params.id);
      if (!notePackage) {
        return res.status(404).json({ message: "Note package not found" });
      }
      res.json(notePackage);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch note package" });
    }
  });

  // Upload new note package (requires authentication)
  app.post("/api/note-packages", requireAuth, upload.array('files', 10), async (req: any, res) => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        return res.status(400).json({ message: "No files uploaded" });
      }

      const user = req.user;
      
      // Check if user is admin for direct approval
      if (user.isAdmin) {
        // Admin: Upload directly to storage channel and approve immediately
        if (!discordClient.isReady()) {
          return res.status(500).json({ message: 'File storage service is not ready. Please try again in a moment.' });
        }
        
        const storageChannel = await discordClient.channels.fetch(DISCORD_STORAGE_CHANNEL_ID) as TextChannel;
        if (!storageChannel) {
          return res.status(500).json({ message: 'File storage channel not accessible' });
        }

        const uploadedFiles = [];
        
        // Upload all files as a single message (package)
        const attachments = files.map(file => new AttachmentBuilder(file.buffer, { name: file.originalname }));
        
        const noteInfo = {
          title: req.body.title,
          subject: req.body.subject,
          authorName: req.body.authorName || user.name,
          fileCount: files.length,
          totalSize: files.reduce((sum, file) => sum + file.size, 0),
          uploadedAt: new Date().toISOString()
        };
        
        const message = await storageChannel.send({
          content: `**Note Package Upload**\n📚 **Title:** ${noteInfo.title}\n📖 **Subject:** ${noteInfo.subject}\n👤 **Author:** ${noteInfo.authorName}\n📁 **Files:** ${noteInfo.fileCount} files\n📊 **Total Size:** ${(noteInfo.totalSize / 1024 / 1024).toFixed(2)} MB\n⏰ **Uploaded:** ${new Date().toLocaleString()}`,
          files: attachments
        });
        
        // For admin uploads, all files are in one message
        for (let i = 0; i < files.length; i++) {
          uploadedFiles.push(`/api/files/${message.id}`);
        }

        const notePackageData = {
          title: req.body.title,
          description: req.body.description || null,
          subject: req.body.subject,
          authorId: user.id,
          authorName: req.body.authorName || user.name,
          files: uploadedFiles,
          previewImage: uploadedFiles[0],
          isApproved: true // Admin uploads are auto-approved
        };

        const validatedData = insertNotePackageSchema.parse(notePackageData);
        const notePackage = await storage.createNotePackage(validatedData);
        
        res.status(201).json(notePackage);
      } else {
        // Regular user: Create pending note and send for approval
        const pendingNoteData = {
          title: req.body.title,
          description: req.body.description || null,
          subject: req.body.subject,
          authorId: user.id,
          authorName: req.body.authorName || user.name,
          files: [], // Will be filled after Discord upload
          previewImage: null
        };
        
        // Upload files to approval channel for review
        const approvalChannel = await discordClient.channels.fetch(DISCORD_APPROVAL_CHANNEL_ID) as TextChannel;
        if (!approvalChannel) {
          return res.status(500).json({ message: 'Approval channel not accessible' });
        }
        
        const attachments = files.map(file => new AttachmentBuilder(file.buffer, { name: file.originalname }));
        
        const approveButton = new ButtonBuilder()
          .setCustomId('approve_note')
          .setLabel('Approve')
          .setStyle(ButtonStyle.Success)
          .setEmoji('✅');
          
        const rejectButton = new ButtonBuilder()
          .setCustomId('reject_note')
          .setLabel('Reject')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('❌');
          
        const row = new ActionRowBuilder<ButtonBuilder>()
          .addComponents(approveButton, rejectButton);
        
        const message = await approvalChannel.send({
          content: `**Pending Note Package**\n📚 **Title:** ${pendingNoteData.title}\n📖 **Subject:** ${pendingNoteData.subject}\n👤 **Author:** ${pendingNoteData.authorName}\n📁 **Files:** ${files.length} files\n📊 **Total Size:** ${(files.reduce((sum, file) => sum + file.size, 0) / 1024 / 1024).toFixed(2)} MB\n⏰ **Submitted:** ${new Date().toLocaleString()}\n\n**Description:** ${pendingNoteData.description || 'None'}`,
          files: attachments,
          components: [row]
        });
        
        // Store as pending note with Discord message ID
        pendingNoteData.files = [`/api/files/${message.id}`];
        pendingNoteData.previewImage = pendingNoteData.files[0];
        
        const validatedPendingData = insertPendingNoteSchema.parse(pendingNoteData);
        const pendingNote = await storage.createPendingNote({
          ...validatedPendingData,
          discordMessageId: message.id
        });
        
        res.status(202).json({ 
          message: 'Note package submitted for approval',
          pendingNote: { ...pendingNote, files: undefined } // Don't send files in response
        });
      }
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ message: error instanceof Error ? error.message : "File upload failed" });
    }
  });

  // Download file from Discord
  app.get('/api/download/:messageId', async (req, res) => {
    try {
      const { messageId } = req.params;
      
      // Try storage channel first
      let channel = await discordClient.channels.fetch(DISCORD_STORAGE_CHANNEL_ID) as TextChannel;
      let message;
      
      try {
        message = await channel.messages.fetch(messageId);
      } catch {
        // If not found in storage, try approval channel
        channel = await discordClient.channels.fetch(DISCORD_APPROVAL_CHANNEL_ID) as TextChannel;
        message = await channel.messages.fetch(messageId);
      }
      
      if (!message || message.attachments.size === 0) {
        return res.status(404).json({ message: 'File not found' });
      }

      const attachment = message.attachments.first();
      if (!attachment) {
        return res.status(404).json({ message: 'No attachment found' });
      }

      // Fetch the file and send it
      const response = await fetch(attachment.url);
      const buffer = await response.arrayBuffer();
      
      res.setHeader('Content-Type', attachment.contentType || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${attachment.name}"`);
      res.send(Buffer.from(buffer));
    } catch (error) {
      console.error('Download error:', error);
      res.status(500).json({ message: 'Failed to download file' });
    }
  });

  // Get file URL from Discord (for viewing)
  app.get('/api/files/:messageId', async (req, res) => {
    try {
      const { messageId } = req.params;
      
      // Try storage channel first
      let channel = await discordClient.channels.fetch(DISCORD_STORAGE_CHANNEL_ID) as TextChannel;
      let message;
      
      try {
        message = await channel.messages.fetch(messageId);
      } catch {
        // If not found in storage, try approval channel
        channel = await discordClient.channels.fetch(DISCORD_APPROVAL_CHANNEL_ID) as TextChannel;
        message = await channel.messages.fetch(messageId);
      }
      
      if (!message || message.attachments.size === 0) {
        return res.status(404).json({ message: 'File not found' });
      }

      const attachment = message.attachments.first();
      if (!attachment) {
        return res.status(404).json({ message: 'No attachment found' });
      }

      res.json({ url: attachment.url, name: attachment.name });
    } catch (error) {
      console.error('File fetch error:', error);
      res.status(500).json({ message: 'Failed to fetch file' });
    }
  });

  // Chat with AI
  app.post("/api/chat", async (req, res) => {
    try {
      const { message } = req.body;
      if (!message) {
        return res.status(400).json({ message: "Message is required" });
      }

      // Call OpenRouter API
      const API_KEY = process.env.OPENROUTER_API_KEY || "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";
      const MODEL = "google/gemma-3n-e2b-it:free";
      
      const systemPrompt = `You are an AI assistant helping Egyptian Thanawya Aama (secondary school) students. You can communicate in both Arabic and English.`;

      const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: message }
          ],
          max_tokens: 1000,
          temperature: 0.7,
        }),
      });

      // Handle all non-200 responses
      if (response.status === 429) {
        return res.status(429).json({ message: "Rate limit reached. Please wait a moment before sending another message." });
      }
      if (response.status === 500) {
        return res.status(500).json({ message: "AI service is temporarily unavailable. Please try again in a moment." });
      }
      if (response.status === 401) {
        return res.status(500).json({ message: "AI service configuration error. Please contact support." });
      }
      if (response.status === 402) {
        return res.status(500).json({ message: "AI service quota exceeded. Please try again later." });
      }
      if (!response.ok) {
        console.error(`OpenRouter API error: ${response.status}`);
        return res.status(500).json({ message: "AI service error. Please try again later." });
      }

      const data = await response.json();
      const aiResponse = data.choices?.[0]?.message?.content || "I apologize, but I couldn't generate a response. Please try again.";

      // Store chat message
      const chatMessage = await storage.createChatMessage({
        message,
        response: aiResponse,
      });

      return res.json({ response: aiResponse, id: chatMessage.id });
    } catch (error) {
      console.error("Chat error:", error);
      
      // Check if response was already sent
      if (res.headersSent) {
        return;
      }
      
      // Handle specific error types
      if (error instanceof Error && error.message.includes("Rate limit")) {
        return res.status(429).json({ message: "Rate limit reached. Please wait a moment before sending another message." });
      }
      
      res.status(500).json({ message: "Failed to process chat message" });
    }
  });

  // Get chat history
  app.get("/api/chat/history", async (req, res) => {
    try {
      const messages = await storage.getChatMessages();
      res.json(messages);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch chat history" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
