export type Modality = 'document' | 'image' | 'audio' | 'video' | 'text';

export interface UserProfile {
  id: string;
  user_id: string;
  full_name: string;
  avatar_url: string | null;
  role: string;
  preferences?: { theme?: 'dark' | 'light' };
}

export interface User {
  id: string;
  email: string;
  createdAt: string;
  mfaEnabled?: boolean;
  profile: UserProfile | null;
}

export interface FileRecord {
  id: string;
  user_id: string;
  file_name: string;
  original_name: string;
  mime_type: string;
  file_type: Modality;
  storage_path: string;
  file_size: number;
  processing_status: 'uploaded' | 'queued' | 'processing' | 'completed' | 'failed';
  processing_progress: number;
  error_message: string | null;
  extracted_summary: string | null;
  extracted_metadata: Record<string, any>;
  created_at: string;
  updated_at: string;
  previewUrl?: string | null;
  chunks?: ContentChunk[];
}

export interface ContentChunk {
  id: string;
  file_id: string;
  file_name?: string;
  file_type?: Modality;
  chunk_index: number;
  content: string;
  modality: Modality;
  page_number: number | null;
  timestamp_start: string | null;
  timestamp_end: string | null;
  similarity?: number;
}

export interface SourceCitation {
  fileId: string;
  fileName: string;
  modality: Modality;
  pageNumber: number | null;
  timestampStart: string | null;
  timestampEnd: string | null;
  excerpt: string;
  similarity?: number;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  source_metadata: SourceCitation[];
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  selected_file_ids: string[];
  created_at: string;
  updated_at: string;
  messages?: Message[];
}

export type ReportType =
  | 'pdf_summary'
  | 'project_report'
  | 'meeting_summary'
  | 'research_report'
  | 'comparison_report'
  | 'study_notes'
  | 'action_items'
  | 'presentation_outline';

export interface AIReport {
  id: string;
  user_id: string;
  title: string;
  report_type: ReportType;
  content: string;
  source_file_ids: string[];
  source_metadata: Array<{ fileId: string; fileName: string; fileType: Modality }>;
  created_at: string;
  updated_at: string;
  isDemo?: boolean;
}

export interface ActivityLog {
  id: string;
  action_type: string;
  description: string;
  metadata: Record<string, any>;
  created_at: string;
}
