import { 
  type NotePackage, 
  type InsertNotePackage, 
  type ChatMessage, 
  type InsertChatMessage,
  type User,
  type InsertUser,
  type Session,
  type InsertSession,
  type PendingNote,
  type InsertPendingNote,
  users,
  sessions,
  notePackages,
  chatMessages,
  pendingNotes
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, asc } from "drizzle-orm";
import { randomUUID } from "crypto";

export interface IStorage {
  // Users
  createUser(user: InsertUser): Promise<User>;
  getUserById(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  updateUser(id: string, updates: Partial<User>): Promise<User>;
  
  // Sessions  
  createSession(session: InsertSession): Promise<Session>;
  getSessionById(id: string): Promise<Session | undefined>;
  deleteSession(id: string): Promise<void>;
  
  // Note packages
  createNotePackage(notePackage: InsertNotePackage, customTimestamp?: Date): Promise<NotePackage>;
  getNotePackages(subject?: string, sortBy?: 'newest' | 'oldest', approvedOnly?: boolean): Promise<NotePackage[]>;
  getNotePackageById(id: string): Promise<NotePackage | undefined>;
  approveNotePackage(id: string): Promise<NotePackage>;
  
  // Pending notes
  createPendingNote(pendingNote: InsertPendingNote): Promise<PendingNote>;
  getPendingNotes(): Promise<PendingNote[]>;
  getPendingNoteById(id: string): Promise<PendingNote | undefined>;
  deletePendingNote(id: string): Promise<void>;
  
  // Chat messages
  createChatMessage(chatMessage: InsertChatMessage): Promise<ChatMessage>;
  getChatMessages(): Promise<ChatMessage[]>;
}

export class DatabaseStorage implements IStorage {
  // Users
  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }
  
  async getUserById(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }
  
  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
  }
  
  async updateUser(id: string, updates: Partial<User>): Promise<User> {
    const [user] = await db.update(users).set(updates).where(eq(users.id, id)).returning();
    return user;
  }
  
  // Sessions
  async createSession(insertSession: InsertSession): Promise<Session> {
    const [session] = await db.insert(sessions).values(insertSession).returning();
    return session;
  }
  
  async getSessionById(id: string): Promise<Session | undefined> {
    const [session] = await db.select().from(sessions).where(eq(sessions.id, id));
    if (session && new Date(session.expiresAt) < new Date()) {
      await this.deleteSession(id);
      return undefined;
    }
    return session;
  }
  
  async deleteSession(id: string): Promise<void> {
    await db.delete(sessions).where(eq(sessions.id, id));
  }

  // Note packages
  async createNotePackage(insertNotePackage: InsertNotePackage, customTimestamp?: Date): Promise<NotePackage> {
    const data = {
      ...insertNotePackage,
      description: insertNotePackage.description || null,
      previewImage: insertNotePackage.previewImage || null,
      ...(customTimestamp && { createdAt: customTimestamp })
    };
    const [notePackage] = await db.insert(notePackages).values(data).returning();
    return notePackage;
  }

  async getNotePackages(subject?: string, sortBy: 'newest' | 'oldest' = 'newest', approvedOnly: boolean = true): Promise<NotePackage[]> {
    let packages: NotePackage[];
    
    // Filter approved packages by default
    if (approvedOnly) {
      packages = await db.select().from(notePackages).where(eq(notePackages.isApproved, true));
    } else {
      packages = await db.select().from(notePackages);
    }
    
    // Filter by subject if provided
    let filteredPackages = packages;
    if (subject) {
      filteredPackages = packages.filter(pkg => pkg.subject === subject);
    }
    
    // Sort by date
    filteredPackages.sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else {
        return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      }
    });
    
    return filteredPackages;
  }

  async getNotePackageById(id: string): Promise<NotePackage | undefined> {
    const [notePackage] = await db.select().from(notePackages).where(eq(notePackages.id, id));
    return notePackage;
  }
  
  async approveNotePackage(id: string): Promise<NotePackage> {
    const [notePackage] = await db.update(notePackages).set({ isApproved: true }).where(eq(notePackages.id, id)).returning();
    return notePackage;
  }
  
  // Pending notes
  async createPendingNote(insertPendingNote: InsertPendingNote): Promise<PendingNote> {
    const [pendingNote] = await db.insert(pendingNotes).values(insertPendingNote).returning();
    return pendingNote;
  }
  
  async getPendingNotes(): Promise<PendingNote[]> {
    return await db.select().from(pendingNotes).orderBy(desc(pendingNotes.createdAt));
  }
  
  async getPendingNoteById(id: string): Promise<PendingNote | undefined> {
    const [pendingNote] = await db.select().from(pendingNotes).where(eq(pendingNotes.id, id));
    return pendingNote;
  }
  
  async deletePendingNote(id: string): Promise<void> {
    await db.delete(pendingNotes).where(eq(pendingNotes.id, id));
  }

  // Chat messages
  async createChatMessage(insertChatMessage: InsertChatMessage): Promise<ChatMessage> {
    const [chatMessage] = await db.insert(chatMessages).values(insertChatMessage).returning();
    return chatMessage;
  }

  async getChatMessages(): Promise<ChatMessage[]> {
    return await db.select().from(chatMessages).orderBy(asc(chatMessages.createdAt));
  }
}

export const storage = new DatabaseStorage();
