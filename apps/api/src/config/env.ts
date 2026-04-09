import "dotenv/config";

import { z } from "zod";

const parseKeyArray = (value: string | undefined): string[] => {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    }
  } catch {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
};

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_PORT: z.coerce.number().default(4000),
  APP_ENCRYPTION_SECRET: z.string().min(32).default("development-only-secret-change-me-now"),
  NEXT_PUBLIC_API_BASE_URL: z.string().default("http://localhost:4000/api"),
  FFMPEG_PATH: z.string().default("ffmpeg"),
  FFPROBE_PATH: z.string().default("ffprobe"),
  OPENAI_KEYS: z.string().optional(),
  GEMINI_KEYS: z.string().optional(),
  ELEVENLABS_KEYS: z.string().optional(),
  PEXELS_API_KEY: z.string().optional(),
  OPENAI_TEXT_MODEL: z.string().default("gpt-4.1-mini"),
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-1"),
  GEMINI_TEXT_MODEL: z.string().default("gemini-2.5-flash"),
  ELEVENLABS_MODEL_ID: z.string().default("eleven_multilingual_v2"),
  ELEVENLABS_VOICE_ID: z.string().default("EXAVITQu4vr4xnSDxMaL"),
  CONTENT_LANGUAGE: z.string().default("en"),
  CONTENT_NICHE: z.string().default("AI, productivity, software, and automation"),
  GOOGLE_DRIVE_CREDENTIALS: z.string().optional(),
  GOOGLE_DRIVE_FOLDER_ID: z.string().optional(),
  YOUTUBE_API_KEY: z.string().optional(),
  YOUTUBE_CLIENT_ID: z.string().optional(),
  YOUTUBE_CLIENT_SECRET: z.string().optional(),
  YOUTUBE_REFRESH_TOKEN: z.string().optional(),
  YOUTUBE_DEFAULT_PRIVACY_STATUS: z.enum(["private", "public", "unlisted"]).default("private"),
  DEFAULT_ENABLE_YOUTUBE_UPLOAD: z
    .string()
    .default("false")
    .transform((value) => value.toLowerCase() === "true"),
  DEFAULT_ENABLE_VIDEO_RENDERING: z
    .string()
    .default("true")
    .transform((value) => value.toLowerCase() === "true")
});

const env = schema.parse(process.env);

export const appEnv = {
  ...env,
  openAiKeys: parseKeyArray(env.OPENAI_KEYS),
  geminiKeys: parseKeyArray(env.GEMINI_KEYS),
  elevenLabsKeys: parseKeyArray(env.ELEVENLABS_KEYS),
  pexelsKeys: env.PEXELS_API_KEY ? [env.PEXELS_API_KEY] : []
};

export type AppEnv = typeof appEnv;
