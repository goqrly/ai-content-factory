import fs from "node:fs/promises";
import path from "node:path";
import type { ScriptPayload } from "@ai-content-factory/shared";

import { appEnv } from "../config/env.js";
import { tempDirectory } from "../config/paths.js";
import { apiKeyRotator } from "../utils/apiKeyRotator.js";

const buildNarrationText = (script: ScriptPayload) =>
  [...script.scenes.map((scene) => scene.narration), script.outro, script.cta].join("\n\n");

export class VoiceService {
  async generateVoice(script: ScriptPayload, runId: string) {
    const outputPath = path.resolve(tempDirectory, `${runId}-audio.mp3`);
    const text = buildNarrationText(script);

    const audioBuffer = await apiKeyRotator.withKey("elevenlabs", async (key) => {
      const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${appEnv.ELEVENLABS_VOICE_ID}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "xi-api-key": key
        },
        body: JSON.stringify({
          text,
          model_id: appEnv.ELEVENLABS_MODEL_ID,
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.76,
            style: 0.2
          }
        })
      });

      if (!response.ok) {
        throw new Error(`ElevenLabs request failed with ${response.status}`);
      }

      return Buffer.from(await response.arrayBuffer());
    });

    await fs.writeFile(outputPath, audioBuffer);
    return outputPath;
  }
}

export const voiceService = new VoiceService();
