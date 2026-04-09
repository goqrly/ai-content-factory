import fs from "node:fs";

import { google } from "googleapis";
import type { ScriptPayload, TopicPayload } from "@ai-content-factory/shared";

import { appEnv } from "../config/env.js";

export class YouTubeService {
  isConfigured() {
    return Boolean(appEnv.YOUTUBE_CLIENT_ID && appEnv.YOUTUBE_CLIENT_SECRET && appEnv.YOUTUBE_REFRESH_TOKEN);
  }

  async uploadVideo(videoPath: string, topic: TopicPayload, script: ScriptPayload) {
    if (!this.isConfigured()) {
      throw new Error("YouTube OAuth credentials are not configured");
    }

    const oauth2Client = new google.auth.OAuth2(appEnv.YOUTUBE_CLIENT_ID, appEnv.YOUTUBE_CLIENT_SECRET);
    oauth2Client.setCredentials({
      refresh_token: appEnv.YOUTUBE_REFRESH_TOKEN
    });

    const youtube = google.youtube({ version: "v3", auth: oauth2Client });
    const scheduledAt = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const shouldSchedule = appEnv.YOUTUBE_DEFAULT_PRIVACY_STATUS === "private";

    const response = await youtube.videos.insert({
      part: ["snippet", "status"],
      requestBody: {
        snippet: {
          title: topic.title,
          description: `${topic.premise}\n\n${script.summary}\n\nTags: ${script.tags.join(", ")}`,
          tags: script.tags
        },
        status: {
          privacyStatus: shouldSchedule ? "private" : appEnv.YOUTUBE_DEFAULT_PRIVACY_STATUS,
          publishAt: shouldSchedule ? scheduledAt : undefined
        }
      },
      media: {
        body: fs.createReadStream(videoPath)
      }
    });

    const id = response.data.id;
    if (!id) {
      throw new Error("YouTube upload did not return a video ID");
    }

    return {
      videoId: id,
      url: `https://www.youtube.com/watch?v=${id}`
    };
  }
}

export const youtubeService = new YouTubeService();
