import type { ProviderName } from "@ai-content-factory/shared";

import { database } from "../config/database.js";
import { appEnv } from "../config/env.js";

const providerFallbacks: Record<ProviderName, string[]> = {
  openai: appEnv.openAiKeys,
  gemini: appEnv.geminiKeys,
  elevenlabs: appEnv.elevenLabsKeys,
  pexels: appEnv.pexelsKeys,
  "google-drive": [],
  youtube: []
};

const rotationState = new Map<ProviderName, number>();

export class ApiKeyRotator {
  getKeys(provider: ProviderName) {
    return database.getProviderKeys(provider, providerFallbacks[provider]);
  }

  async withKey<T>(
    provider: ProviderName,
    action: (apiKey: string) => Promise<T>,
    shouldFallback = (error: unknown) => {
      if (error instanceof Error) {
        return !/400|401|403/.test(error.message);
      }

      return true;
    }
  ): Promise<T> {
    const keys = this.getKeys(provider);
    if (keys.length === 0) {
      throw new Error(`No API keys configured for provider ${provider}`);
    }

    const startIndex = rotationState.get(provider) ?? 0;

    for (let offset = 0; offset < keys.length; offset += 1) {
      const index = (startIndex + offset) % keys.length;
      const key = keys[index];
      if (!key) {
        continue;
      }

      try {
        const result = await action(key);
        rotationState.set(provider, (index + 1) % keys.length);
        database.recordUsage(provider, true);
        return result;
      } catch (error) {
        database.recordUsage(provider, false);
        if (offset === keys.length - 1 || !shouldFallback(error)) {
          throw error;
        }
      }
    }

    throw new Error(`All API keys failed for provider ${provider}`);
  }
}

export const apiKeyRotator = new ApiKeyRotator();
