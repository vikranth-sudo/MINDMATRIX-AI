import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email('Valid email is required').max(255).transform((v) => v.toLowerCase().trim()),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(100).trim(),
});

export const loginSchema = z.object({
  email: z.string().email('Valid email is required').transform((v) => v.toLowerCase().trim()),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).trim().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  preferences: z.record(z.any()).optional(),
});

export const renameFileSchema = z.object({
  fileName: z.string().min(1, 'File name cannot be empty').max(255).trim(),
});

export const chatSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z.string().min(1, 'Message cannot be empty').max(10000),
  fileIds: z.array(z.string().uuid()).optional().default([]),
  stream: z.boolean().optional().default(false),
});

export const summarizeSchema = z.object({
  fileId: z.string().uuid().optional(),
  text: z.string().min(1).max(100000).optional(),
  style: z.enum(['concise', 'detailed', 'executive', 'bullets']).optional().default('detailed'),
}).refine((d) => d.fileId || d.text, { message: 'Either fileId or text must be provided' });

export const analyzeSchema = z.object({
  fileIds: z.array(z.string().uuid()).min(1, 'At least one fileId is required'),
  prompt: z.string().min(1).max(5000).optional().default('Perform a comprehensive multimodal analysis of the selected sources.'),
});

export const extractSchema = z.object({
  fileId: z.string().uuid().optional(),
  text: z.string().min(1).max(100000).optional(),
  extractType: z.enum(['entities', 'keywords', 'action_items', 'dates_names', 'topics', 'all']).optional().default('all'),
}).refine((d) => d.fileId || d.text, { message: 'Either fileId or text must be provided' });

export const searchSchema = z.object({
  query: z.string().min(1, 'Search query is required').max(1000),
  modalities: z.array(z.enum(['document', 'image', 'audio', 'video', 'text'])).optional(),
  fileIds: z.array(z.string().uuid()).optional(),
  limit: z.number().int().min(1).max(50).optional().default(15),
});

export const createConversationSchema = z.object({
  title: z.string().min(1).max(200).trim().optional().default('New Intelligence Session'),
  selectedFileIds: z.array(z.string().uuid()).optional().default([]),
});

export const updateConversationSchema = z.object({
  title: z.string().min(1).max(200).trim().optional(),
  selectedFileIds: z.array(z.string().uuid()).optional(),
});

export const generateReportSchema = z.object({
  title: z.string().min(2).max(200).trim(),
  reportType: z.enum([
    'pdf_summary',
    'project_report',
    'meeting_summary',
    'research_report',
    'comparison_report',
    'study_notes',
    'action_items',
    'presentation_outline',
  ]),
  fileIds: z.array(z.string().uuid()).min(1, 'Select at least one source file'),
  instructions: z.string().max(3000).optional().default(''),
});

export const updateReportSchema = z.object({
  title: z.string().min(2).max(200).trim().optional(),
  content: z.string().min(1).optional(),
});
