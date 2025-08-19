import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Users table
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  password: varchar("password").notNull(),
  name: text("name").notNull(),
  isAdmin: boolean("is_admin").default(false).notNull(),
  discordMessageId: varchar("discord_message_id"), // Discord message storing user info
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Sessions table
export const sessions = pgTable("sessions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const notePackages = pgTable("note_packages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  subject: varchar("subject", { length: 50 }).notNull(),
  authorId: varchar("author_id").references(() => users.id).notNull(),
  authorName: text("author_name").notNull(),
  files: text("files").array().notNull(), // Array of file URLs/paths
  previewImage: text("preview_image"),
  isApproved: boolean("is_approved").default(false).notNull(),
  approvalDiscordMessageId: varchar("approval_discord_message_id"), // Discord approval message
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Pending notes for approval
export const pendingNotes = pgTable("pending_notes", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  subject: varchar("subject", { length: 50 }).notNull(),
  authorId: varchar("author_id").references(() => users.id).notNull(),
  authorName: text("author_name").notNull(),
  files: text("files").array().notNull(),
  previewImage: text("preview_image"),
  discordMessageId: varchar("discord_message_id"), // Discord approval message
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  message: text("message").notNull(),
  response: text("response").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  discordMessageId: true,
});

export const insertSessionSchema = createInsertSchema(sessions).omit({
  id: true,
  createdAt: true,
});

export const insertNotePackageSchema = createInsertSchema(notePackages).omit({
  id: true,
  createdAt: true,
  isApproved: true,
  approvalDiscordMessageId: true,
});

export const insertPendingNoteSchema = createInsertSchema(pendingNotes).omit({
  id: true,
  createdAt: true,
  discordMessageId: true,
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  createdAt: true,
});

// Types
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Session = typeof sessions.$inferSelect;
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type NotePackage = typeof notePackages.$inferSelect;
export type InsertNotePackage = z.infer<typeof insertNotePackageSchema>;
export type PendingNote = typeof pendingNotes.$inferSelect;
export type InsertPendingNote = z.infer<typeof insertPendingNoteSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;

// Login schema
export const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

export const registerSchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export type LoginData = z.infer<typeof loginSchema>;
export type RegisterData = z.infer<typeof registerSchema>;

// Subjects enum for validation
export const SUBJECTS = [
  "chemistry",
  "physics", 
  "arabic",
  "english",
  "biology",
  "history",
  "geography",
  "math"
] as const;

export type Subject = typeof SUBJECTS[number];
