import { z } from "zod";
import type { ScriptPayload, TopicPayload } from "@ai-content-factory/shared";

import { appEnv } from "../config/env.js";
import { llmService } from "./llm.service.js";

const sceneSchema = z.object({
  id: z.string().min(2).max(32),
  title: z.string().min(3).max(80),
  narration: z.string().min(80).max(1200),
  visualQuery: z.string().min(3).max(120),
  overlayText: z.string().max(80).optional(),
  estimatedDurationSeconds: z.number().min(6).max(60)
});

const scriptSchema = z.object({
  title: z.string().min(10).max(120),
  summary: z.string().min(50).max(320),
  hook: z.string().min(20).max(220),
  intro: z.string().min(20).max(220),
  outro: z.string().min(20).max(220),
  tags: z.array(z.string().min(2)).min(4).max(12),
  scenes: z.array(sceneSchema).min(5).max(8),
  retentionNotes: z.array(z.string().min(12).max(140)).min(3).max(6),
  cta: z.string().min(15).max(160)
});

export class ScriptService {
  async generateScript(topic: TopicPayload): Promise<ScriptPayload> {
    const prompt = `
You are a senior YouTube scriptwriter creating a high-retention narration script.
Language: ${appEnv.CONTENT_LANGUAGE}.

Topic:
- Title: ${topic.title}
- Premise: ${topic.premise}
- Audience: ${topic.audience}
- Angle: ${topic.angle}
- Keywords: ${topic.keywords.join(", ")}

Requirements:
- Start with a curiosity-driven hook in the first 20 seconds.
- Use a human, conversational tone.
- Build momentum scene by scene with escalating insight.
- The scenes array must represent the full spoken script in sequence.
- Each scene needs a strong visual search phrase for stock footage.
- Aim for 5 to 8 scenes and a total video length around 3 to 5 minutes.
- Avoid robotic filler and generic transitions.
- Keep narration optimized for voiceover pacing.

Return an object with:
- title
- summary
- hook
- intro
- outro
- tags
- scenes
- retentionNotes
- cta
`;

    return llmService.generateStructured(prompt, scriptSchema);
  }
}

export const scriptService = new ScriptService();
