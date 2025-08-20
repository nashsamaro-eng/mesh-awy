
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
import { randomUUID } from "crypto";

// Configure Discord Bot
const DISCORD_BOT_TOKEN = "MTQwMDI1NzMwOTkyMTI0NzM0NA.GC06qQ.ounq0M3xuKLss8CRYQtunmsfT8kc3Svhja1vuM";
const DISCORD_STORAGE_CHANNEL_ID = "1352654906481311756"; // Storage channel for approved notes
const DISCORD_USERS_CHANNEL_ID = "1407493079849504861"; // User registration and password storage channel
const DISCORD_APPROVAL_CHANNEL_ID = "1352821942306078741"; // Pending notes approval channel

const discordClient = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

discordClient.login(DISCORD_BOT_TOKEN).catch(console.error);

discordClient.on('ready', async () => {
  console.log(`Discord bot logged in as ${discordClient.user?.tag}`);
  await syncNotesFromDiscord();
});

discordClient.on('error', console.error);

// Helper function to process approval
async function processApproval(interaction: any, message: any, pendingNote: any) {
  try {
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
      content: `**Approved Note Package**\n📚 **Title:** ${pendingNote.title}\n📖 **Subject:** ${pendingNote.subject}\n👤 **Author:** ${pendingNote.authorName}\n📁 **Files:** ${attachments.length} files\n📊 **Total Size:** ${(attachments.reduce((sum, att) => sum + att.size, 0) / 1024 / 1024).toFixed(2)} MB\n⏰ **Approved:** ${new Date().toLocaleString()}\n\n**Description:** ${pendingNote.description || 'None'}`,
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
      isApproved: true
    };

    await storage.createNotePackage(approvedNoteData, pendingNote.createdAt);

    // Remove from pending if it exists in storage
    if (pendingNote.id && await storage.findPendingNoteByDiscordMessageId(message.id)) {
      await storage.deletePendingNote(pendingNote.id);
    }

    // Update the approval message
    const updatedContent = message.content + `\n\n✅ **APPROVED** by ${interaction.user.username} at ${new Date().toLocaleString()}`;
    await message.edit({ 
      content: updatedContent, 
      components: [] // Remove buttons
    });

    await interaction.reply({ content: '✅ Note package approved and published!', ephemeral: true });
  } catch (error) {
    console.error('Approval processing error:', error);
    await interaction.reply({ content: 'An error occurred while processing the approval.', ephemeral: true });
  }
}

// Helper function to process rejection
async function processRejection(interaction: any, message: any) {
  try {
    // Update the approval message
    const updatedContent = message.content + `\n\n❌ **REJECTED** by ${interaction.user.username} at ${new Date().toLocaleString()}`;
    await message.edit({ 
      content: updatedContent, 
      components: [] // Remove buttons
    });

    await interaction.reply({ content: '❌ Note package rejected and removed from pending.', ephemeral: true });
  } catch (error) {
    console.error('Rejection processing error:', error);
    await interaction.reply({ content: 'An error occurred while processing the rejection.', ephemeral: true });
  }
}

// Handle approval/rejection button interactions
discordClient.on('interactionCreate', async interaction => {
  if (!interaction.isButton()) return;

  const { customId, message } = interaction;

  if (customId === 'approve_note' || customId === 'reject_note') {
    try {
      // Find the pending note by Discord message ID
      const pendingNote = await storage.findPendingNoteByDiscordMessageId(message.id);

      if (!pendingNote) {
        // If not found in storage, try to parse from Discord message for legacy support
        const titleMatch = message.content.match(/\*\*Title:\*\* (.+)/);
        const subjectMatch = message.content.match(/\*\*Subject:\*\* (.+)/);
        const authorMatch = message.content.match(/\*\*Author:\*\* (.+)/);
        const descriptionMatch = message.content.match(/\*\*Description:\*\* (.+)/);

        if (!titleMatch || !subjectMatch || !authorMatch) {
          await interaction.reply({ content: 'Could not parse note information from Discord message.', ephemeral: true });
          return;
        }

        // Create a temporary pending note object for processing
        const tempPendingNote = {
          id: randomUUID(),
          title: titleMatch[1].trim(),
          subject: subjectMatch[1].trim(),
          authorName: authorMatch[1].trim(),
          description: descriptionMatch ? descriptionMatch[1].trim() : null,
          authorId: randomUUID(), // Generate temp ID since we can't get it from old messages
          files: [`/api/files/${message.id}`],
          previewImage: `/api/files/${message.id}`,
          discordMessageId: message.id,
          createdAt: message.createdAt
        };

        // Process the approval with temp data
        if (customId === 'approve_note') {
          await processApproval(interaction, message, tempPendingNote);
        } else {
          await processRejection(interaction, message);
        }
        return;
      }

      if (customId === 'approve_note') {
        await processApproval(interaction, message, pendingNote);
      } else if (customId === 'reject_note') {
        // Remove from pending if it exists in storage
        if (pendingNote.id && await storage.findPendingNoteByDiscordMessageId(message.id)) {
          await storage.deletePendingNote(pendingNote.id);
        }
        
        await processRejection(interaction, message);
      }

    } catch (error) {
      console.error('Approval interaction error:', error);
      await interaction.reply({ content: 'An error occurred while processing the approval.', ephemeral: true });
    }
  }
});

// Function to find user in Discord messages
async function findUserInDiscord(email: string, password?: string) {
  try {
    const channel = await discordClient.channels.fetch(DISCORD_USERS_CHANNEL_ID) as TextChannel;
    if (!channel) {
      console.error('Discord auth channel not found');
      return null;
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

    // Search for user registration message
    for (const message of messages) {
      if (message.content.includes('**User Registration**') && message.content.includes(email)) {
        const nameMatch = message.content.match(/\*\*Name:\*\* (.+)/);
        const emailMatch = message.content.match(/\*\*Email:\*\* (.+)/);
        const passwordMatch = message.content.match(/\*\*Password:\*\* (.+)/);
        const idMatch = message.content.match(/\*\*User ID:\*\* (.+)/);

        if (nameMatch && emailMatch && passwordMatch && idMatch) {
          const storedPassword = passwordMatch[1].trim();
          const userId = idMatch[1].trim();

          // If password is provided (login), check it matches
          if (password && password !== storedPassword) {
            continue;
          }

          return {
            id: userId,
            name: nameMatch[1].trim(),
            email: emailMatch[1].trim(),
            isAdmin: emailMatch[1].trim() === "mohamedeltanekhy51@gmail.com"
          };
        }
      }
    }

    return null;
  } catch (error) {
    console.error('Error searching Discord for user:', error);
    return null;
  }
}

// Function to sync note packages from Discord messages
async function syncNotesFromDiscord() {
  try {
    console.log('Syncing note packages from Discord...');

    // Sync from storage channel (approved notes)
    await syncFromChannel(DISCORD_STORAGE_CHANNEL_ID, true);
    
    // Sync from approval channel (pending notes)
    await syncFromChannel(DISCORD_APPROVAL_CHANNEL_ID, false);

  } catch (error) {
    console.error('Error syncing from Discord:', error);
  }
}

// Helper function to sync from a specific channel
async function syncFromChannel(channelId: string, isApproved: boolean) {
  try {
    const channel = await discordClient.channels.fetch(channelId) as TextChannel;
    if (!channel) {
      console.error(`Discord channel ${channelId} not found for syncing`);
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

    let syncedCount = 0;

    for (const message of messages) {
      // Only process messages from the bot itself and with attachments
      if (message.author.id !== discordClient.user?.id || message.attachments.size === 0) {
        continue;
      }

      // Parse both old format and new format messages
      let titleMatch, subjectMatch, authorMatch, descriptionMatch;
      
      if (message.content.includes('**Note Package Upload**') || 
          message.content.includes('**Approved Note Package**') ||
          message.content.includes('**Pending Note Package**')) {
        // New format
        titleMatch = message.content.match(/\*\*Title:\*\* (.+)/);
        subjectMatch = message.content.match(/\*\*Subject:\*\* (.+)/);
        authorMatch = message.content.match(/\*\*Author:\*\* (.+)/);
        descriptionMatch = message.content.match(/\*\*Description:\*\* (.+)/);
      } else if (message.content.includes('**Note Upload**')) {
        // Legacy format
        titleMatch = message.content.match(/\*\*Title:\*\* (.+)/);
        subjectMatch = message.content.match(/\*\*Subject:\*\* (.+)/);
        authorMatch = message.content.match(/\*\*Author:\*\* (.+)/);
      }

      if (titleMatch && subjectMatch && authorMatch) {
        const title = titleMatch[1].trim();
        const subject = subjectMatch[1].trim().toLowerCase();
        const authorName = authorMatch[1].trim();
        const description = descriptionMatch ? descriptionMatch[1].trim() : null;

        // Check status from message content
        const isApprovedMessage = message.content.includes('✅ **APPROVED**');
        const isRejectedMessage = message.content.includes('❌ **REJECTED**');
        
        if (isApproved) {
          // Storage channel - check if already exists
          const existingPackages = await storage.getNotePackages();
          const exists = existingPackages.some(pkg => 
            pkg.title === title && 
            pkg.subject === subject && 
            pkg.authorName === authorName &&
            pkg.files.some(file => file.includes(message.id))
          );

          if (!exists) {
            // Create multiple file URLs for all attachments
            const attachmentCount = message.attachments.size;
            const files = Array.from({ length: attachmentCount }, (_, index) => `/api/files/${message.id}?index=${index}`);
            
            const notePackageData = {
              title: title,
              description: description,
              subject: subject,
              authorId: randomUUID(), // Generate UUID for legacy messages
              authorName: authorName,
              files: files,
              previewImage: `/api/files/${message.id}?index=0`, // First file as preview
              isApproved: true
            };

            await storage.createNotePackage(notePackageData, message.createdAt);
            syncedCount++;
            console.log(`Synced approved note package: ${title} by ${authorName} (${attachmentCount} files)`);
          }
        } else {
          // Approval channel - track pending notes unless already approved/rejected
          if (!isApprovedMessage && !isRejectedMessage) {
            const existingPending = await storage.findPendingNoteByDiscordMessageId(message.id);
            
            if (!existingPending) {
              // Create multiple file URLs for all attachments
              const attachmentCount = message.attachments.size;
              const files = Array.from({ length: attachmentCount }, (_, index) => `/api/files/${message.id}?index=${index}`);
              
              const pendingNoteData = {
                title: title,
                description: description,
                subject: subject,
                authorId: randomUUID(),
                authorName: authorName,
                files: files,
                previewImage: `/api/files/${message.id}?index=0`,
                discordMessageId: message.id
              };

              await storage.createPendingNote(pendingNoteData);
              syncedCount++;
              console.log(`Synced pending note: ${title} by ${authorName} (${attachmentCount} files)`);
            }
          }
        }
      }
    }

    console.log(`Successfully synced ${syncedCount} ${isApproved ? 'approved' : 'pending'} notes from Discord channel.`);
  } catch (error) {
    console.error(`Error syncing from channel ${channelId}:`, error);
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

  storage.getSessionById(sessionId).then(async (session) => {
    if (!session) {
      return res.status(401).json({ message: 'Invalid session' });
    }

    // Find the user data from Discord using the session's userId
    try {
      const channel = await discordClient.channels.fetch(DISCORD_USERS_CHANNEL_ID) as TextChannel;
      if (!channel) {
        return res.status(500).json({ message: 'Authentication service unavailable' });
      }

      // Search for the user in Discord messages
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

      // Find user by ID in Discord messages
      let foundUser = null;
      for (const message of messages) {
        if (message.content.includes('**User Registration**') && message.content.includes(session.userId)) {
          const nameMatch = message.content.match(/\*\*Name:\*\* (.+)/);
          const emailMatch = message.content.match(/\*\*Email:\*\* (.+)/);

          if (nameMatch && emailMatch) {
            foundUser = {
              id: session.userId,
              name: nameMatch[1].trim(),
              email: emailMatch[1].trim(),
              isAdmin: emailMatch[1].trim() === "mohamedeltanekhy51@gmail.com"
            };
            break;
          }
        }
      }

      if (!foundUser) {
        return res.status(401).json({ message: 'User not found' });
      }

      req.user = foundUser;
      req.sessionId = sessionId;
      next();
    } catch (error) {
      console.error('Auth middleware error:', error);
      return res.status(500).json({ message: 'Authentication error' });
    }
  }).catch(err => {
    console.error('Session lookup error:', err);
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
      const { email, password, name } = validatedData;

      // Check if user already exists in Discord
      const existingUser = await findUserInDiscord(email);
      if (existingUser) {
        return res.status(400).json({ message: 'Email already registered' });
      }

      // Store user info in Discord
      try {
        const usersChannel = await discordClient.channels.fetch(DISCORD_USERS_CHANNEL_ID) as TextChannel;
        if (usersChannel) {
          const userId = randomUUID();
          const message = await usersChannel.send({
            content: `**User Registration**\n👤 **Name:** ${name}\n📧 **Email:** ${email}\n🔑 **Password:** ${password}\n🆔 **User ID:** ${userId}\n⏰ **Registered:** ${new Date().toLocaleString()}`
          });

          // Create session for the newly registered user
          const user = {
            id: userId,
            name: name,
            email: email,
            isAdmin: email === "mohamedeltanekhy51@gmail.com"
          };

          const sessionId = randomUUID();
          const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

          await storage.createSession({
            id: sessionId,
            userId: user.id,
            expiresAt
          });

          res.cookie('sessionId', sessionId, {
            httpOnly: true,
            secure: false, // Set to true in production
            maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
          });

          res.status(201).json({ user: user });
        } else {
          res.status(500).json({ message: 'Failed to register: Discord channel not accessible.' });
        }
      } catch (discordError) {
        console.error('Discord registration error:', discordError);
        res.status(500).json({ message: 'Failed to register due to Discord error.' });
      }
    } catch (error) {
      console.error('Registration error:', error);
      res.status(400).json({ message: error instanceof Error ? error.message : 'Registration failed' });
    }
  });

  app.post('/api/login', async (req, res) => {
    try {
      const validatedData = loginSchema.parse(req.body);
      const { email, password } = validatedData;

      // Find user in Discord messages
      const user = await findUserInDiscord(email, password);

      if (!user) {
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

      res.json({ user });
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
    // User data is already loaded in the requireAuth middleware
    res.json({ user: req.user });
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
          content: `**Note Package Upload**\n📚 **Title:** ${noteInfo.title}\n📖 **Subject:** ${noteInfo.subject}\n👤 **Author:** ${noteInfo.authorName}\n📁 **Files:** ${noteInfo.fileCount} files\n📊 **Total Size:** ${(noteInfo.totalSize / 1024 / 1024).toFixed(2)} MB\n⏰ **Uploaded:** ${new Date().toLocaleString()}\n\n**Description:** ${req.body.description || 'None'}`,
          files: attachments
        });

        // Create file URLs for each attachment with index
        for (let i = 0; i < files.length; i++) {
          uploadedFiles.push(`/api/files/${message.id}?index=${i}`);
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

        // Store as pending note with Discord message ID - create file URLs for each attachment
        const fileUrls = Array.from({ length: files.length }, (_, index) => `/api/files/${message.id}?index=${index}`);
        pendingNoteData.files = fileUrls;
        pendingNoteData.previewImage = fileUrls[0];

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
      const { index } = req.query;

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

      let attachment;
      if (index !== undefined) {
        // Get specific file by index
        const attachmentArray = Array.from(message.attachments.values());
        const fileIndex = parseInt(index as string, 10);
        
        if (fileIndex < 0 || fileIndex >= attachmentArray.length) {
          return res.status(404).json({ message: 'File index out of range' });
        }
        attachment = attachmentArray[fileIndex];
      } else {
        // Get first file (default behavior)
        attachment = message.attachments.first();
      }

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
      const { index } = req.query;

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

      if (index !== undefined) {
        // Get specific file by index
        const attachmentArray = Array.from(message.attachments.values());
        const fileIndex = parseInt(index as string, 10);
        
        if (fileIndex < 0 || fileIndex >= attachmentArray.length) {
          return res.status(404).json({ message: 'File index out of range' });
        }

        const attachment = attachmentArray[fileIndex];
        res.json({ url: attachment.url, name: attachment.name });
      } else {
        // Get first file (default behavior)
        const attachment = message.attachments.first();
        if (!attachment) {
          return res.status(404).json({ message: 'No attachment found' });
        }
        res.json({ url: attachment.url, name: attachment.name });
      }
    } catch (error) {
      console.error('File fetch error:', error);
      res.status(500).json({ message: 'Failed to fetch file' });
    }
  });

  // Get all files URLs from a Discord message
  app.get('/api/files/:messageId/all', async (req, res) => {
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
        return res.status(404).json({ message: 'Files not found' });
      }

      const attachments = Array.from(message.attachments.values());
      const files = attachments.map((attachment, index) => ({
        url: attachment.url,
        name: attachment.name,
        index: index
      }));

      res.json({ files: files.map(f => f.url), count: files.length, details: files });
    } catch (error) {
      console.error('Files fetch error:', error);
      res.status(500).json({ message: 'Failed to fetch files' });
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

  // Get user's notes (approved, pending, rejected)
  app.get("/api/user/notes", requireAuth, async (req: any, res) => {
    try {
      const userId = req.user.id;
      
      // Get approved notes
      const approvedNotes = await storage.getNotePackagesByAuthor(userId, true);
      
      // Get pending notes
      const pendingNotes = await storage.getPendingNotesByAuthor(userId);
      
      // Get rejected notes (we'll track these in the future)
      const rejectedNotes: any[] = []; // Placeholder for now
      
      res.json({
        approved: approvedNotes,
        pending: pendingNotes,
        rejected: rejectedNotes
      });
    } catch (error) {
      console.error('Error fetching user notes:', error);
      res.status(500).json({ message: "Failed to fetch user notes" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
