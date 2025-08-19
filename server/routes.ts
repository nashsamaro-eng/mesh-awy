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

discordClient.on('ready', () => {
  console.log(`Discord bot logged in as ${discordClient.user?.tag}`);
});

discordClient.on('error', console.error);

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
      const MODEL = "openai/gpt-oss-20b:free";
      
      const systemPrompt = `You are an AI assistant helping Egyptian Thanawya Aama (secondary school) students. You can communicate in both Arabic and English. Your role is to help students understand concepts in chemistry, physics, mathematics, biology, Arabic, English, history, and geography. Always provide clear, educational responses that are appropriate for high school level students in Egypt. Be encouraging and supportive in your responses.`;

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
