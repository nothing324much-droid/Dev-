export type NavSection =
  | "dashboard"
  | "studio"
  | "library"
  | "design"
  | "projects"
  | "settings";

export type EngineType = "elevenlabs" | "gemini";

export type ThemePreference = "dark" | "light" | "system";

export type WritingMode =
  | "youtube"
  | "story"
  | "educational"
  | "podcast"
  | "ad"
  | "short"
  | "improve"
  | "summarize"
  | "prepare";

export interface VoiceItem {
  id: string;
  name: string;
  engine: EngineType;
  category: string;
  description: string;
  language: string;
  accent: string;
  gender: string;
  style: string;
  previewUrl?: string | null;
  labels?: Record<string, string>;
}

export interface ServerStatus {
  geminiConfigured: boolean;
  elevenLabsConfigured: boolean;
  maxTextLength: number;
  geminiVoices: Array<{
    id: string;
    name: string;
    gender: string;
    accent: string;
    style: string;
    category: string;
  }>;
  elevenLabsModels: Array<{
    id: string;
    name: string;
    description: string;
  }>;
  elevenLabsFormats: Array<{
    id: string;
    label: string;
    mimeType: string;
  }>;
}

export interface VoiceProjectRecord {
  id: string;
  title: string;
  text: string;
  engine: EngineType;
  voiceId: string;
  voiceName: string;
  language: string;
  modelId: string;
  format: string;
  durationSec: number;
  category?: string;
  createdAt: string;
  updatedAt: string;
  syncedToCloud?: boolean;
}

export interface CustomVoicePreset {
  id: string;
  name: string;
  description: string;
  accent?: string;
  tone?: string;
  style?: string;
  baseVoice: string;
  createdAt: string;
}

export interface GeneratedClip {
  id: string;
  title: string;
  blob: Blob;
  mimeType: string;
  durationSec: number;
  peaks: number[];
  engine: EngineType;
  voiceId: string;
  voiceName: string;
  language: string;
  modelId: string;
  format: string;
  text: string;
  createdAt: string;
}

export interface ElevenLabsSubscription {
  tier: string;
  character_count: number;
  character_limit: number;
  can_use_instant_voice_cloning: boolean;
}
