import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { PipelineLogEntry, PipelineOutput, PipelineStage } from "@ai-content-factory/shared";

import { database } from "../config/database.js";
import { outputDirectory } from "../config/paths.js";
import { scriptService } from "../services/script.service.js";
import { thumbnailService } from "../services/thumbnail.service.js";
import { topicService } from "../services/topic.service.js";
import { uploadService } from "../services/upload.service.js";
import { videoService } from "../services/video.service.js";
import { voiceService } from "../services/voice.service.js";
import { youtubeService } from "../services/youtube.service.js";
import type { PipelineContext } from "../types/runtime.js";
import { logWithLevel } from "../utils/logger.js";
import { withRetry } from "../utils/retry.js";

let activeRun: Promise<PipelineOutput> | null = null;

const logStage = (
  runId: string,
  stage: PipelineStage | "system",
  level: PipelineLogEntry["level"],
  message: string,
  details?: Record<string, unknown>
) => {
  const entry: PipelineLogEntry = {
    id: crypto.randomUUID(),
    runId,
    stage,
    level,
    message,
    createdAt: new Date().toISOString(),
    details
  };

  database.recordLog(entry);
  logWithLevel(level, message, { runId, stage, details });
};

const toOutput = (context: PipelineContext, status: PipelineOutput["status"]): PipelineOutput => {
  if (!context.topic || !context.script) {
    throw new Error("Pipeline context is incomplete");
  }

  return {
    runId: context.runId,
    createdAt: context.startedAt,
    topic: context.topic,
    script: context.script,
    audioPath: context.assets.audioPath,
    thumbnailPath: context.assets.thumbnailPath,
    videoPath: context.assets.videoPath,
    subtitlesPath: context.assets.subtitlesPath,
    driveLink: context.assets.driveLink,
    youtubeVideoId: context.assets.youtubeVideoId,
    youtubeUrl: context.assets.youtubeUrl,
    status
  };
};

const recentTitles = () => database.getRuns(20).map((run) => run.topic.title);

const copyToCanonicalOutput = async (context: PipelineContext, status: PipelineOutput["status"]) => {
  const manifestPath = path.resolve(outputDirectory, "metadata.json");
  await fs.writeFile(manifestPath, JSON.stringify([toOutput(context, status)], null, 2), "utf8");

  if (context.assets.audioPath) {
    await fs.copyFile(context.assets.audioPath, path.resolve(outputDirectory, "audio.mp3"));
  }
  if (context.assets.thumbnailPath) {
    await fs.copyFile(context.assets.thumbnailPath, path.resolve(outputDirectory, "thumbnail.png"));
  }
  if (context.assets.subtitlesPath) {
    await fs.copyFile(context.assets.subtitlesPath, path.resolve(outputDirectory, "subtitles.srt"));
  }
  if (context.assets.videoPath) {
    await fs.copyFile(context.assets.videoPath, path.resolve(outputDirectory, "video.mp4"));
  }
};

const runStage = async <T>(context: PipelineContext, stage: PipelineStage, task: () => Promise<T>): Promise<T> => {
  logStage(context.runId, stage, "info", `Starting ${stage} stage`);

  try {
    const result = await withRetry(task, {
      retries: 2,
      shouldRetry: (error) => !(error instanceof Error && /401|403/.test(error.message))
    });
    logStage(context.runId, stage, "info", `Completed ${stage} stage`);
    return result;
  } catch (error) {
    logStage(context.runId, stage, "error", `Failed ${stage} stage`, {
      error: error instanceof Error ? error.message : "Unknown error"
    });
    throw error;
  }
};

export const getPipelineStatus = () => ({
  running: Boolean(activeRun)
});

export const executePipeline = async (): Promise<PipelineOutput> => {
  if (activeRun) {
    return activeRun;
  }

  const context: PipelineContext = {
    runId: crypto.randomUUID(),
    startedAt: new Date().toISOString(),
    settings: database.getSettings(),
    assets: {}
  };

  activeRun = (async () => {
    let status: PipelineOutput["status"] = "failed";

    try {
      if (context.settings.enableVideoRendering) {
        await videoService.verifyFfmpeg();
      }

      context.topic = await runStage(context, "topic", async () => topicService.generateTopic(recentTitles()));
      context.script = await runStage(context, "script", async () => scriptService.generateScript(context.topic!));
      context.assets.audioPath = await runStage(context, "voice", async () => voiceService.generateVoice(context.script!, context.runId));

      if (context.settings.enableVideoRendering) {
        const clips = await runStage(context, "video-assets", async () => videoService.fetchStockClips(context.script!.scenes, context.runId));
        context.assets.subtitlesPath = await runStage(context, "subtitles", async () =>
          videoService.generateSubtitles(context.script!, context.assets.audioPath!, context.runId)
        );
        context.assets.videoPath = await runStage(context, "render", async () =>
          videoService.renderVideo(clips, context.script!, context.assets.audioPath!, context.assets.subtitlesPath!, context.runId)
        );
      }

      context.assets.thumbnailPath = await runStage(context, "thumbnail", async () =>
        thumbnailService.generateThumbnail(context.topic!, context.script!, context.runId)
      );

      const primaryUploadPath = context.assets.videoPath ?? context.assets.audioPath;
      if (primaryUploadPath) {
        try {
          context.assets.driveLink = await runStage(context, "upload", async () =>
            uploadService.uploadToDrive(primaryUploadPath, path.basename(primaryUploadPath))
          );
        } catch (error) {
          logStage(context.runId, "upload", "warn", "Drive upload skipped after failure", {
            error: error instanceof Error ? error.message : "Unknown error"
          });
        }
      }

      if (context.settings.enableYouTubeUpload && context.assets.videoPath) {
        try {
          const youtubeUpload = await runStage(context, "youtube", async () =>
            youtubeService.uploadVideo(context.assets.videoPath!, context.topic!, context.script!)
          );
          context.assets.youtubeVideoId = youtubeUpload.videoId;
          context.assets.youtubeUrl = youtubeUpload.url;
        } catch (error) {
          logStage(context.runId, "youtube", "warn", "YouTube upload skipped after failure", {
            error: error instanceof Error ? error.message : "Unknown error"
          });
        }
      }

      status = context.assets.videoPath ? "success" : "partial";
      const output = toOutput(context, status);
      database.recordRun(output);
      await copyToCanonicalOutput(context, status);
      return output;
    } catch (error) {
      logStage(context.runId, "system", "error", "Pipeline execution failed", {
        error: error instanceof Error ? error.message : "Unknown error"
      });

      if (context.topic && context.script) {
        const output = toOutput(context, "failed");
        database.recordRun(output);
        await copyToCanonicalOutput(context, "failed");
        return output;
      }

      throw error;
    } finally {
      activeRun = null;
    }
  })();

  return activeRun;
};
