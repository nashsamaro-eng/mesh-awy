import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertNotePackageSchema, insertChatMessageSchema, SUBJECTS } from "@shared/schema";
import multer from "multer";
import path from "path";
import fs from "fs";
import { Client, GatewayIntentBits, TextChannel, AttachmentBuilder } from "discord.js";
import express from "express";

// Configure Discord Bot
const DISCORD_BOT_TOKEN = "MTQwMDI1NzMwOTkyMTI0NzM0NA.GC06qQ.ounq0M3xuKLss8CRYQtunmsfT8kc3Svhja1vuM";
const DISCORD_CHANNEL_ID = "1352654906481311756";

const discordClient = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

discordClient.login(DISCORD_BOT_TOKEN).catch(console.error);

discordClient.on('ready', async () => {
  console.log(`Discord bot logged in as ${discordClient.user?.tag}`);
  await syncNotesFromDiscord();
});

discordClient.on('error', console.error);

// Function to sync note packages from Discord messages
async function syncNotesFromDiscord() {
  try {
    console.log('Syncing note packages from Discord...');
    
    const channel = await discordClient.channels.fetch(DISCORD_CHANNEL_ID) as TextChannel;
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

    // Create note packages from grouped messages
    let syncedCount = 0;
    for (const [key, files] of Array.from(notePackageGroups.entries())) {
      if (files.length > 0) {
        const firstFile = files[0];
        
        // Check if this note package already exists in storage
        const existingPackages = await storage.getNotePackages();
        const exists = existingPackages.some(pkg => 
          pkg.title === firstFile.title && 
          pkg.subject === firstFile.subject && 
          pkg.authorName === firstFile.authorName
        );
        
        if (!exists) {
          // Find the earliest timestamp from all files in this package
          const earliestTimestamp = files.reduce((earliest, file) => {
            return file.createdAt < earliest ? file.createdAt : earliest;
          }, files[0].createdAt);
          
          const notePackageData = {
            title: firstFile.title,
            description: null,
            subject: firstFile.subject,
            authorName: firstFile.authorName,
            files: files.map((f: any) => f.url),
            previewImage: files[0].url,
          };
          
          await storage.createNotePackage(notePackageData, earliestTimestamp);
          syncedCount++;
        }
      }
    }
    
    console.log(`Synced ${syncedCount} note packages from Discord`);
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

export async function registerRoutes(app: Express): Promise<Server> {
  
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
  
  // Get all note packages with optional filtering
  app.get("/api/note-packages", async (req, res) => {
    try {
      const { subject, sortBy } = req.query;
      const packages = await storage.getNotePackages(
        subject as string, 
        sortBy as 'newest' | 'oldest'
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

  // Upload new note package
  app.post("/api/note-packages", upload.array('files', 10), async (req, res) => {
    try {
      const files = req.files as Express.Multer.File[];
      if (!files || files.length === 0) {
        return res.status(400).json({ message: "No files uploaded" });
      }

      // Upload files to Discord
      if (!discordClient.isReady()) {
        return res.status(500).json({ message: 'File storage service is not ready. Please try again in a moment.' });
      }
      
      const channel = await discordClient.channels.fetch(DISCORD_CHANNEL_ID) as TextChannel;
      if (!channel) {
        return res.status(500).json({ message: 'File storage channel not accessible' });
      }

      const uploadedFiles = [];
      const fileMessageIds = [];
      
      for (const file of files) {
        const attachment = new AttachmentBuilder(file.buffer, { name: file.originalname });
        
        const noteInfo = {
          title: req.body.title,
          subject: req.body.subject,
          authorName: req.body.authorName,
          fileName: file.originalname,
          fileSize: file.size,
          uploadedAt: new Date().toISOString()
        };
        
        const message = await channel.send({
          content: `**Note Upload**\n📚 **Title:** ${noteInfo.title}\n📖 **Subject:** ${noteInfo.subject}\n👤 **Author:** ${noteInfo.authorName}\n📄 **File:** ${noteInfo.fileName}\n📊 **Size:** ${(noteInfo.fileSize / 1024 / 1024).toFixed(2)} MB\n⏰ **Uploaded:** ${new Date().toLocaleString()}`,
          files: [attachment]
        });
        
        uploadedFiles.push(`/api/files/${message.id}`);
        fileMessageIds.push(message.id);
      }

      const notePackageData = {
        title: req.body.title,
        description: req.body.description || null,
        subject: req.body.subject,
        authorName: req.body.authorName,
        files: uploadedFiles,
        previewImage: uploadedFiles[0], // Use first file URL as preview
      };

      const validatedData = insertNotePackageSchema.parse(notePackageData);
      const notePackage = await storage.createNotePackage(validatedData);
      
      res.status(201).json(notePackage);
    } catch (error) {
      console.error("Upload error:", error);
      res.status(500).json({ message: error instanceof Error ? error.message : "File upload failed" });
    }
  });

  // Download file from Discord
  app.get('/api/download/:messageId', async (req, res) => {
    try {
      const { messageId } = req.params;
      
      const channel = await discordClient.channels.fetch(DISCORD_CHANNEL_ID) as TextChannel;
      if (!channel) {
        return res.status(404).json({ message: 'Discord channel not found' });
      }

      const message = await channel.messages.fetch(messageId);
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
      
      const channel = await discordClient.channels.fetch(DISCORD_CHANNEL_ID) as TextChannel;
      if (!channel) {
        return res.status(404).json({ message: 'Discord channel not found' });
      }

      const message = await channel.messages.fetch(messageId);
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
