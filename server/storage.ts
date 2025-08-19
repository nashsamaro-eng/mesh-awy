import { type NotePackage, type InsertNotePackage, type ChatMessage, type InsertChatMessage } from "@shared/schema";
import { randomUUID } from "crypto";

export interface IStorage {
  // Note packages
  createNotePackage(notePackage: InsertNotePackage, customTimestamp?: Date): Promise<NotePackage>;
  getNotePackages(subject?: string, sortBy?: 'newest' | 'oldest'): Promise<NotePackage[]>;
  getNotePackageById(id: string): Promise<NotePackage | undefined>;
  
  // Chat messages
  createChatMessage(chatMessage: InsertChatMessage): Promise<ChatMessage>;
  getChatMessages(): Promise<ChatMessage[]>;
}

export class MemStorage implements IStorage {
  private notePackages: Map<string, NotePackage>;
  private chatMessages: Map<string, ChatMessage>;

  constructor() {
    this.notePackages = new Map();
    this.chatMessages = new Map();
  }

  async createNotePackage(insertNotePackage: InsertNotePackage, customTimestamp?: Date): Promise<NotePackage> {
    const id = randomUUID();
    const notePackage: NotePackage = {
      ...insertNotePackage,
      id,
      description: insertNotePackage.description || null,
      previewImage: insertNotePackage.previewImage || null,
      createdAt: customTimestamp || new Date(),
    };
    this.notePackages.set(id, notePackage);
    return notePackage;
  }

  async getNotePackages(subject?: string, sortBy: 'newest' | 'oldest' = 'newest'): Promise<NotePackage[]> {
    let packages = Array.from(this.notePackages.values());
    
    // Filter by subject if provided
    if (subject) {
      packages = packages.filter(pkg => pkg.subject === subject);
    }
    
    // Sort by date
    packages.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
    });
    
    return packages;
  }

  async getNotePackageById(id: string): Promise<NotePackage | undefined> {
    return this.notePackages.get(id);
  }

  async createChatMessage(insertChatMessage: InsertChatMessage): Promise<ChatMessage> {
    const id = randomUUID();
    const chatMessage: ChatMessage = {
      ...insertChatMessage,
      id,
      createdAt: new Date(),
    };
    this.chatMessages.set(id, chatMessage);
    return chatMessage;
  }

  async getChatMessages(): Promise<ChatMessage[]> {
    return Array.from(this.chatMessages.values()).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }
}

export const storage = new MemStorage();
