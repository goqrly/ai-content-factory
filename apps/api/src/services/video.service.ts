import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import type { Scene, ScriptPayload } from "@ai-content-factory/shared";

import { appEnv } from "../config/env.js";
import { outputDirectory, tempDirectory } from "../config/paths.js";
import { buildRenderArgs, buildSubtitleBurnArgs, type RenderClip } from "../utils/ffmpegBuilder.js";
import { apiKeyRotator } from "../utils/apiKeyRotator.js";

interface PexelsFile {
  width: number;
  height: number;
  link: string;
}

interface PexelsVideo {
  id: number;
  duration: number;
  video_files: PexelsFile[];
}

const sanitizeFileName = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

const runProcess = (command: string, args: string[]) =>
  new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(stderr || `${command} exited with code ${code}`));
      }
    });
  });

const runProbe = async (filePath: string) =>
  new Promise<number>((resolve, reject) => {
    const child = spawn(appEnv.FFPROBE_PATH, [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "default=noprint_wrappers=1:nokey=1",
      filePath
    ]);

    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(stderr || `ffprobe exited with ${code}`));
        return;
      }

      resolve(Number.parseFloat(stdout.trim()));
    });
  });

const timecode = (seconds: number) => {
  const totalMilliseconds = Math.round(seconds * 1000);
  const hours = Math.floor(totalMilliseconds / 3_600_000);
  const minutes = Math.floor((totalMilliseconds % 3_600_000) / 60_000);
  const secs = Math.floor((totalMilliseconds % 60_000) / 1_000);
  const millis = totalMilliseconds % 1_000;
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${secs
    .toString()
    .padStart(2, "0")},${millis.toString().padStart(3, "0")}`;
};

const splitNarrationIntoSubtitleChunks = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((segment) => segment.trim())
    .filter(Boolean);

export class VideoService {
  private async getScaledSceneDurations(script: ScriptPayload, audioPath: string) {
    const audioDuration = await runProbe(audioPath);
    const totalWords = script.scenes.reduce((sum, scene) => sum + scene.narration.split(/\s+/).length, 0);

    if (totalWords === 0) {
      return script.scenes.map((scene) => scene.estimatedDurationSeconds);
    }

    return script.scenes.map((scene) => {
      const sceneWords = scene.narration.split(/\s+/).length;
      return (sceneWords / totalWords) * audioDuration;
    });
  }

  async generateSubtitles(script: ScriptPayload, audioPath: string, runId: string) {
    const outputPath = path.resolve(outputDirectory, `${runId}-subtitles.srt`);
    const sceneDurations = await this.getScaledSceneDurations(script, audioPath);

    let cursor = 0;
    let subtitleIndex = 1;
    const lines: string[] = [];

    for (const [index, scene] of script.scenes.entries()) {
      const sceneWords = scene.narration.split(/\s+/).length || 1;
      const sceneDuration = sceneDurations[index] ?? scene.estimatedDurationSeconds;
      const chunks = splitNarrationIntoSubtitleChunks(scene.narration);

      for (const chunk of chunks) {
        const chunkWords = chunk.split(/\s+/).length;
        const chunkDuration = Math.max((chunkWords / sceneWords) * sceneDuration, 1.2);
        lines.push(
          `${subtitleIndex}`,
          `${timecode(cursor)} --> ${timecode(cursor + chunkDuration)}`,
          chunk,
          ""
        );
        subtitleIndex += 1;
        cursor += chunkDuration;
      }
    }

    await fs.writeFile(outputPath, lines.join("\n"), "utf8");
    return outputPath;
  }

  async fetchStockClips(scenes: Scene[], runId: string): Promise<RenderClip[]> {
    const clips: RenderClip[] = [];

    for (const [index, scene] of scenes.entries()) {
      const video = await this.searchBestVideo(scene.visualQuery);
      const chosenFile = video.video_files
        .filter((file) => file.width >= 1280 && file.height >= 720)
        .sort((left, right) => right.width * right.height - left.width * left.height)[0] ?? video.video_files[0];

      if (!chosenFile) {
        throw new Error(`No downloadable Pexels asset found for query "${scene.visualQuery}"`);
      }

      const outputPath = path.resolve(tempDirectory, `${runId}-scene-${index + 1}-${sanitizeFileName(scene.visualQuery)}.mp4`);
      const response = await fetch(chosenFile.link);
      if (!response.ok) {
        throw new Error(`Failed to download stock clip for "${scene.visualQuery}"`);
      }

      await fs.writeFile(outputPath, Buffer.from(await response.arrayBuffer()));
      clips.push({
        path: outputPath,
        durationSeconds: scene.estimatedDurationSeconds
      });
    }

    return clips;
  }

  async renderVideo(clips: RenderClip[], script: ScriptPayload, audioPath: string, subtitlesPath: string, runId: string) {
    if (clips.length === 0) {
      throw new Error("Cannot render video without clips");
    }

    const draftPath = path.resolve(tempDirectory, `${runId}-draft.mp4`);
    const finalPath = path.resolve(outputDirectory, `${runId}-video.mp4`);
    const scaledDurations = await this.getScaledSceneDurations(script, audioPath);
    const normalizedClips = clips.map((clip, index) => ({
      ...clip,
      durationSeconds: Math.max(scaledDurations[index] ?? clip.durationSeconds, 4)
    }));

    await runProcess(appEnv.FFMPEG_PATH, buildRenderArgs(normalizedClips, audioPath, draftPath));
    await runProcess(appEnv.FFMPEG_PATH, buildSubtitleBurnArgs(draftPath, subtitlesPath, finalPath));
    return finalPath;
  }

  async verifyFfmpeg() {
    await runProcess(appEnv.FFMPEG_PATH, ["-version"]);
    await runProcess(appEnv.FFPROBE_PATH, ["-version"]);
  }

  private async searchBestVideo(query: string): Promise<PexelsVideo> {
    return apiKeyRotator.withKey("pexels", async (key) => {
      const response = await fetch(
        `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=10&orientation=landscape`,
        {
          headers: {
            Authorization: key
          }
        }
      );

      if (!response.ok) {
        throw new Error(`Pexels request failed with ${response.status}`);
      }

      const payload = (await response.json()) as { videos: PexelsVideo[] };
      const bestVideo = payload.videos
        ?.filter((video) => video.duration >= 6)
        ?.sort((left, right) => right.duration - left.duration)?.[0];

      if (!bestVideo) {
        throw new Error(`Pexels did not return a video for "${query}"`);
      }

      return bestVideo;
    });
  }
}

export const videoService = new VideoService();
