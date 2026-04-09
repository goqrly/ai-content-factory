import { z } from "zod";
import type { TopicPayload } from "@ai-content-factory/shared";

import { appEnv } from "../config/env.js";
import { llmService } from "./llm.service.js";

const topicSchema = z.object({
  title: z.string().min(12).max(120),
  premise: z.string().min(40).max(320),
  keywords: z.array(z.string().min(2)).min(3).max(8),
  audience: z.string().min(8).max(80),
  angle: z.string().min(12).max(160)
});

export class TopicService {
  async generateTopic(previousTitles: string[]): Promise<TopicPayload> {
    const prompt = `
You are an elite YouTube content strategist.
Generate one original video idea for the niche: ${appEnv.CONTENT_NICHE}.
Language: ${appEnv.CONTENT_LANGUAGE}.

Requirements:
- Topic must be high-curiosity and evergreen.
- Title should be clickable but credible.
- Angle should create a clear story arc and payoff.
- Avoid overlap with these recent titles:
${previousTitles.length > 0 ? previousTitles.map((title) => `- ${title}`).join("\n") : "- none"}

Return an object with:
- title
- premise
- keywords
- audience
- angle
`;

    return llmService.generateStructured(prompt, topicSchema);
  }
}

export const topicService = new TopicService();
