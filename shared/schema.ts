import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, jsonb, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Reference Images table - stores uploaded design references
export const referenceImages = pgTable("reference_images", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  filename: text("filename").notNull(),
  filepath: text("filepath").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  metadata: jsonb("metadata"), // stores vision analysis results
  embedding: jsonb("embedding"), // stores OpenAI embedding vector
});

export const insertReferenceImageSchema = createInsertSchema(referenceImages).omit({
  id: true,
  uploadedAt: true,
});

export type InsertReferenceImage = z.infer<typeof insertReferenceImageSchema>;
export type ReferenceImage = typeof referenceImages.$inferSelect;

// Design Projects table - stores user design requests and results
export const designProjects = pgTable("design_projects", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  category: text("category").notNull(),
  theme: text("theme").notNull(),
  motifs: text("motifs").array().notNull(),
  stones: text("stones").array(),
  materialRatio: text("material_ratio").notNull(),
  customNotes: text("custom_notes"),
  referenceImageIds: text("reference_image_ids").array(), // links to reference images
  sketchPlan: text("sketch_plan"),
  imagePrompt: text("image_prompt"),
  generatedImageUrl: text("generated_image_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDesignProjectSchema = createInsertSchema(designProjects).omit({
  id: true,
  createdAt: true,
});

// Schema for validating user input only (without generated fields)
export const designProjectInputSchema = createInsertSchema(designProjects).omit({
  id: true,
  createdAt: true,
  sketchPlan: true,
  imagePrompt: true,
  generatedImageUrl: true,
});

export type InsertDesignProject = z.infer<typeof insertDesignProjectSchema>;
export type DesignProject = typeof designProjects.$inferSelect;

// Design Iterations table - stores edit history for designs
export const designIterations = pgTable("design_iterations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  designProjectId: varchar("design_project_id").notNull().references(() => designProjects.id),
  iterationNumber: integer("iteration_number").notNull(),
  editPrompt: text("edit_prompt").notNull(),
  sourceImageUrl: text("source_image_url").notNull(),
  resultImageUrl: text("result_image_url").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertDesignIterationSchema = createInsertSchema(designIterations).omit({
  id: true,
  createdAt: true,
});

export type InsertDesignIteration = z.infer<typeof insertDesignIterationSchema>;
export type DesignIteration = typeof designIterations.$inferSelect;

// Google Drive import request schema
export const driveImportRequestSchema = z.object({
  folderUrl: z.string().min(1, "Folder URL is required"),
});

export type DriveImportRequest = z.infer<typeof driveImportRequestSchema>;
