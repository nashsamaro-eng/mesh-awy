import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const notePackages = pgTable("note_packages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  description: text("description"),
  subject: varchar("subject", { length: 50 }).notNull(),
  authorName: text("author_name").notNull(),
  files: text("files").array().notNull(), // Array of file URLs/paths
  previewImage: text("preview_image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const chatMessages = pgTable("chat_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  message: text("message").notNull(),
  response: text("response").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertNotePackageSchema = createInsertSchema(notePackages).omit({
  id: true,
  createdAt: true,
});

export const insertChatMessageSchema = createInsertSchema(chatMessages).omit({
  id: true,
  createdAt: true,
});

export type InsertNotePackage = z.infer<typeof insertNotePackageSchema>;
export type NotePackage = typeof notePackages.$inferSelect;
export type InsertChatMessage = z.infer<typeof insertChatMessageSchema>;
export type ChatMessage = typeof chatMessages.$inferSelect;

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
