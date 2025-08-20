import { randomUUID } from "crypto";
import type { InsertUser, User, Session, InsertNotePackage, NotePackage, InsertChatMessage, ChatMessage, InsertPendingNote, PendingNote } from "@shared/schema";
import { eq, desc, asc, and } from "drizzle-orm"; // Imported as requested, but not used in current in-memory implementation

// In-memory storage for sessions since we're using Discord for user data
const sessions = new Map<string, Session>();
const chatMessages: ChatMessage[] = [];
const pendingNotes = new Map<string, PendingNote & { discordMessageId: string, authorId?: string }>();
const notePackages = new Map<string, NotePackage & { authorId?: string }>;

export class DiscordStorage {
  // User management (Discord-based)
  async createUser(userData: InsertUser): Promise<User> {
    console.log(`Simulating Discord user creation: Creating user with email ${userData.email}`);
    return {
      id: randomUUID(),
      ...userData,
      createdAt: new Date(),
    };
  }

  async getUserById(id: string): Promise<User | undefined> {
    console.log(`Simulating Discord lookup: Getting user with ID ${id}`);
    return undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    console.log(`Simulating Discord search: Searching for user with email ${email}`);
    return undefined;
  }

  async updateUser(id: string, userData: any) {
    console.log(`Simulating Discord update: Updating user with ID ${id}`);
    return { id, ...userData };
  }

  // Sessions - Fixed implementation
  async createSession(sessionData: { id: string; userId: string; expiresAt: Date }): Promise<Session> {
    const session: Session = {
      id: sessionData.id,
      userId: sessionData.userId,
      expiresAt: sessionData.expiresAt,
      createdAt: new Date()
    };
    sessions.set(session.id, session);
    console.log(`Created session ${session.id} for user ${session.userId}`);
    return session;
  }

  async getSessionById(id: string): Promise<Session | undefined> {
    const session = sessions.get(id);
    if (session && session.expiresAt > new Date()) {
      return session;
    }
    if (session) {
      sessions.delete(id); // Clean up expired session
    }
    return undefined;
  }

  async deleteSession(id: string): Promise<void> {
    sessions.delete(id);
    console.log(`Deleted session ${id}`);
  }

  // Note package management (Discord-based)
  async createNotePackage(notePackageData: InsertNotePackage & { authorId?: string }, createdAt?: Date): Promise<NotePackage> {
    const notePackage = {
      id: randomUUID(),
      ...notePackageData,
      subject: notePackageData.subject || null,
      previewImage: notePackageData.previewImage || null,
      isApproved: notePackageData.isApproved === undefined ? false : notePackageData.isApproved,
      createdAt: createdAt || new Date(),
      authorId: notePackageData.authorId // Added authorId
    };
    notePackages.set(notePackage.id, notePackage as NotePackage & { authorId?: string });
    console.log(`Created note package ${notePackage.id}`);
    return notePackage;
  }

  async getNotePackageById(id: string): Promise<NotePackage | undefined> {
    return notePackages.get(id);
  }

  async getNotePackages(subject?: string, sortBy?: 'newest' | 'oldest', approvedOnly?: boolean): Promise<NotePackage[]> {
    let packages = Array.from(notePackages.values());

    if (approvedOnly) {
      packages = packages.filter(pkg => pkg.isApproved);
    }

    if (subject) {
      packages = packages.filter(pkg => pkg.subject === subject);
    }

    packages.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortBy === 'oldest' ? dateA - dateB : dateB - dateA;
    });

    return packages;
  }

  async updateNotePackage(id: string, data: Partial<NotePackage> & { authorId?: string }): Promise<NotePackage | undefined> {
    const existing = notePackages.get(id);
    if (existing) {
      const updated = { ...existing, ...data };
      notePackages.set(id, updated as NotePackage & { authorId?: string });
      return updated;
    }
    return undefined;
  }

  async deleteNotePackage(id: string): Promise<void> {
    notePackages.delete(id);
    console.log(`Deleted note package ${id}`);
  }

  // Pending notes management
  async createPendingNote(noteData: InsertPendingNote & { discordMessageId: string, authorId?: string }): Promise<PendingNote> {
    const pendingNote = {
      id: randomUUID(),
      ...noteData,
      createdAt: new Date(),
      authorId: noteData.authorId // Added authorId
    };
    pendingNotes.set(pendingNote.id, pendingNote);
    console.log(`Created pending note ${pendingNote.id} with Discord message ${noteData.discordMessageId}`);
    return pendingNote;
  }

  async getPendingNotes(): Promise<(PendingNote & { discordMessageId: string, authorId?: string })[]> {
    return Array.from(pendingNotes.values());
  }

  async deletePendingNote(id: string): Promise<void> {
    pendingNotes.delete(id);
    console.log(`Deleted pending note ${id}`);
  }

  async findPendingNoteByDiscordMessageId(messageId: string): Promise<(PendingNote & { discordMessageId: string, authorId?: string }) | undefined> {
    return Array.from(pendingNotes.values()).find(note => note.discordMessageId === messageId);
  }

  // Chat messages
  async createChatMessage(messageData: InsertChatMessage): Promise<ChatMessage> {
    const chatMessage: ChatMessage = {
      id: randomUUID(),
      ...messageData,
      createdAt: new Date(),
    };
    chatMessages.push(chatMessage);
    return chatMessage;
  }

  async getChatMessages(): Promise<ChatMessage[]> {
    return chatMessages;
  }

  // Methods to fetch user notes by author
  async getNotePackagesByAuthor(authorId: string, approvedOnly: boolean = false): Promise<NotePackage[]> {
    let packages = Array.from(notePackages.values()).filter(pkg => pkg.authorId === authorId);

    if (approvedOnly) {
      packages = packages.filter(pkg => pkg.isApproved);
    }

    packages.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return desc(dateA) - desc(dateB); // Simulate desc order
    });

    return packages;
  }

  async getPendingNotesByAuthor(authorId: string): Promise<PendingNote[]> {
    const pending = Array.from(pendingNotes.values()).filter(note => note.authorId === authorId);
    
    // Simulate desc order for createdAt
    pending.sort((a, b) => {
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return desc(dateA) - desc(dateB);
    });
    
    return pending;
  }
}

export const storage = new DiscordStorage();