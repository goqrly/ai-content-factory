export type ProviderName =
  | "openai"
  | "gemini"
  | "elevenlabs"
  | "pexels"
  | "google-drive"
  | "youtube";

export type PipelineStage =
  | "topic"
  | "script"
  | "voice"
  | "video-assets"
  | "subtitles"
  | "render"
  | "thumbnail"
  | "upload"
  | "metadata"
  | "youtube";

export interface Scene {
  id: string;
  title: string;
  narration: string;
  visualQuery: string;
  overlayText?: string;
  estimatedDurationSeconds: number;
}

export interface ScriptPayload {
  title: string;
  summary: string;
  hook: string;
  intro: string;
  outro: string;
  tags: string[];
  scenes: Scene[];
  retentionNotes: string[];
  cta: string;
}

export interface TopicPayload {
  title: string;
  premise: string;
  keywords: string[];
  audience: string;
  angle: string;
}

export interface PipelineOutput {
  runId: string;
  createdAt: string;
  topic: TopicPayload;
  script: ScriptPayload;
  audioPath?: string;
  thumbnailPath?: string;
  videoPath?: string;
  subtitlesPath?: string;
  driveLink?: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  status: "success" | "partial" | "failed";
}

export interface PipelineLogEntry {
  id: string;
  runId: string;
  stage: PipelineStage | "system";
  level: "info" | "warn" | "error";
  message: string;
  createdAt: string;
  details?: Record<string, unknown>;
}

export interface PipelineSettings {
  enableYouTubeUpload: boolean;
  enableVideoRendering: boolean;
}

export interface DailyMetric {
  date: string;
  count: number;
}

export interface ApiUsageMetric {
  provider: ProviderName;
  requestCount: number;
  failureCount: number;
  lastUsedAt?: string;
}

export interface DashboardPayload {
  totals: {
    videosGenerated: number;
    successfulRuns: number;
    failedRuns: number;
  };
  videosPerDay: DailyMetric[];
  usage: ApiUsageMetric[];
  runs: PipelineOutput[];
  logs: PipelineLogEntry[];
  settings: PipelineSettings;
  providerKeyCounts: Record<string, number>;
}
