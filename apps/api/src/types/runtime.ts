import type { PipelineOutput, PipelineSettings, ScriptPayload, TopicPayload } from "@ai-content-factory/shared";

export interface PipelineAssets {
  audioPath: string;
  subtitlesPath?: string;
  thumbnailPath?: string;
  videoPath?: string;
  driveLink?: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
}

export interface PipelineContext {
  runId: string;
  startedAt: string;
  settings: PipelineSettings;
  topic?: TopicPayload;
  script?: ScriptPayload;
  assets: Partial<PipelineAssets>;
}

export type PipelineStageResult = PipelineOutput;
