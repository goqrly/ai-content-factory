import path from "node:path";
import sharp from "sharp";
import type { ScriptPayload, TopicPayload } from "@ai-content-factory/shared";

import { appEnv } from "../config/env.js";
import { outputDirectory } from "../config/paths.js";
import { apiKeyRotator } from "../utils/apiKeyRotator.js";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class ThumbnailService {
  async generateThumbnail(topic: TopicPayload, script: ScriptPayload, runId: string) {
    const outputPath = path.resolve(outputDirectory, `${runId}-thumbnail.png`);

    try {
      const imageBuffer = await apiKeyRotator.withKey("openai", async (key) => {
        const response = await fetch("https://api.openai.com/v1/images/generations", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key}`
          },
          body: JSON.stringify({
            model: appEnv.OPENAI_IMAGE_MODEL,
            size: "1536x1024",
            prompt: `Create a cinematic YouTube thumbnail for the topic "${topic.title}".
Visual style: modern, dramatic, high contrast, editorial.
The main emotion should support this angle: ${topic.angle}.
Avoid watermarks, UI chrome, and readable text.`,
            response_format: "b64_json"
          })
        });

        if (!response.ok) {
          throw new Error(`OpenAI image generation failed with ${response.status}`);
        }

        const payload = (await response.json()) as { data?: Array<{ b64_json?: string }> };
        const encoded = payload.data?.[0]?.b64_json;
        if (!encoded) {
          throw new Error("OpenAI image response was empty");
        }

        return Buffer.from(encoded, "base64");
      });

      const title = topic.title.length > 46 ? `${topic.title.slice(0, 43)}...` : topic.title;
      const overlay = Buffer.from(`
        <svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stop-color="rgba(3,7,18,0.08)"/>
              <stop offset="100%" stop-color="rgba(3,7,18,0.88)"/>
            </linearGradient>
          </defs>
          <rect width="1280" height="720" fill="url(#fade)"/>
          <rect x="64" y="78" rx="18" ry="18" width="260" height="44" fill="rgba(253,224,71,0.95)"/>
          <text x="90" y="108" font-family="Arial" font-size="24" font-weight="700" fill="#111827">AI CONTENT FACTORY</text>
          <text x="72" y="538" font-family="Arial" font-size="68" font-weight="900" fill="#ffffff">${escapeHtml(title)}</text>
          <text x="72" y="604" font-family="Arial" font-size="26" font-weight="500" fill="#d1d5db">${escapeHtml(
            script.retentionNotes[0] ?? topic.angle
          )}</text>
        </svg>
      `);

      await sharp(imageBuffer).resize(1280, 720).composite([{ input: overlay }]).png().toFile(outputPath);
      return outputPath;
    } catch {
      const fallbackSvg = Buffer.from(`
        <svg width="1280" height="720" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stop-color="#0f172a"/>
              <stop offset="60%" stop-color="#1d4ed8"/>
              <stop offset="100%" stop-color="#f97316"/>
            </linearGradient>
          </defs>
          <rect width="1280" height="720" fill="url(#bg)"/>
          <circle cx="1070" cy="180" r="140" fill="rgba(255,255,255,0.12)"/>
          <circle cx="1180" cy="120" r="48" fill="rgba(255,255,255,0.18)"/>
          <text x="72" y="126" font-family="Arial" font-size="28" font-weight="700" fill="#fde047">AUTOMATED CONTENT</text>
          <text x="72" y="404" font-family="Arial" font-size="78" font-weight="900" fill="#ffffff">${escapeHtml(topic.title)}</text>
          <text x="72" y="478" font-family="Arial" font-size="28" font-weight="500" fill="#e2e8f0">${escapeHtml(
            topic.angle
          )}</text>
        </svg>
      `);

      await sharp(fallbackSvg).png().toFile(outputPath);
      return outputPath;
    }
  }
}

export const thumbnailService = new ThumbnailService();
