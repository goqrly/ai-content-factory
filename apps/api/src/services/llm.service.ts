import { z } from "zod";

import { appEnv } from "../config/env.js";
import { apiKeyRotator } from "../utils/apiKeyRotator.js";

const extractJson = (raw: string) => {
  const fencedMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const content = fencedMatch?.[1] ?? raw;
  return JSON.parse(content.trim());
};

const extractOpenAiText = (payload: any): string => {
  if (typeof payload.output_text === "string" && payload.output_text.length > 0) {
    return payload.output_text;
  }

  const outputText = payload.output
    ?.flatMap((item: any) => item.content ?? [])
    ?.find((item: any) => item.type === "output_text")?.text;

  if (typeof outputText === "string" && outputText.length > 0) {
    return outputText;
  }

  throw new Error("OpenAI response did not contain text output");
};

export class LlmService {
  async generateStructured<T>(prompt: string, schema: z.ZodSchema<T>): Promise<T> {
    const providers = [
      { provider: "openai" as const, enabled: appEnv.openAiKeys.length > 0 },
      { provider: "gemini" as const, enabled: appEnv.geminiKeys.length > 0 }
    ].filter((entry) => entry.enabled);

    if (providers.length === 0) {
      throw new Error("No text generation providers are configured");
    }

    let lastError: unknown;
    for (const entry of providers) {
      try {
        const payload = entry.provider === "openai"
          ? await this.generateWithOpenAi(prompt)
          : await this.generateWithGemini(prompt);
        return schema.parse(payload);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("All text generation providers failed");
  }

  private async generateWithOpenAi(prompt: string): Promise<unknown> {
    return apiKeyRotator.withKey("openai", async (key) => {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`
        },
        body: JSON.stringify({
          model: appEnv.OPENAI_TEXT_MODEL,
          input: `${prompt}\n\nReturn valid JSON only. Do not wrap it in markdown.`,
          text: {
            verbosity: "medium"
          }
        })
      });

      if (!response.ok) {
        throw new Error(`OpenAI request failed with ${response.status}`);
      }

      const payload = await response.json();
      return extractJson(extractOpenAiText(payload));
    });
  }

  private async generateWithGemini(prompt: string): Promise<unknown> {
    return apiKeyRotator.withKey("gemini", async (key) => {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${appEnv.GEMINI_TEXT_MODEL}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: `${prompt}\n\nReturn valid JSON only. Do not wrap it in markdown.` }]
              }
            ],
            generationConfig: {
              responseMimeType: "application/json"
            }
          })
        }
      );

      if (!response.ok) {
        throw new Error(`Gemini request failed with ${response.status}`);
      }

      const payload = await response.json();
      const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== "string" || !text.length) {
        throw new Error("Gemini response did not include content");
      }

      return extractJson(text);
    });
  }
}

export const llmService = new LlmService();
