import express from "express";
import { z } from "zod";

import { database } from "../config/database.js";
import { executePipeline, getPipelineStatus } from "../pipeline/mainPipeline.js";

const settingsSchema = z.object({
  enableYouTubeUpload: z.boolean().optional(),
  enableVideoRendering: z.boolean().optional()
});

const providerKeySchema = z.object({
  provider: z.enum(["openai", "gemini", "elevenlabs", "pexels"]),
  key: z.string().min(8),
  label: z.string().min(2).max(80).optional()
});

export const apiRouter = express.Router();

apiRouter.get("/health", (_request, response) => {
  response.json({
    ok: true,
    status: getPipelineStatus()
  });
});

apiRouter.get("/dashboard", (_request, response) => {
  response.json(database.getDashboardPayload());
});

apiRouter.get("/runs", (request, response) => {
  const limit = Number.parseInt(String(request.query.limit ?? "25"), 10);
  response.json(database.getRuns(Number.isFinite(limit) ? limit : 25));
});

apiRouter.get("/logs", (request, response) => {
  const limit = Number.parseInt(String(request.query.limit ?? "100"), 10);
  response.json(database.getLogs(Number.isFinite(limit) ? limit : 100));
});

apiRouter.get("/settings", (_request, response) => {
  response.json(database.getSettings());
});

apiRouter.patch("/settings", (request, response) => {
  const payload = settingsSchema.parse(request.body);
  response.json(database.updateSettings(payload));
});

apiRouter.get("/provider-keys", (_request, response) => {
  response.json(
    database.getProviderKeyRecords().map((record) => ({
      id: record.id,
      provider: record.provider,
      label: record.label,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt
    }))
  );
});

apiRouter.post("/provider-keys", (request, response) => {
  const payload = providerKeySchema.parse(request.body);
  const created = database.addProviderKey(payload.provider, payload.key, payload.label);
  response.status(201).json({
    id: created.id,
    provider: created.provider,
    label: created.label,
    createdAt: created.createdAt,
    updatedAt: created.updatedAt
  });
});

apiRouter.delete("/provider-keys/:id", (request, response) => {
  const id = Number.parseInt(request.params.id, 10);
  database.removeProviderKey(id);
  response.status(204).send();
});

apiRouter.get("/pipeline/status", (_request, response) => {
  response.json(getPipelineStatus());
});

apiRouter.post("/pipeline/trigger", async (_request, response, next) => {
  try {
    void executePipeline();
    response.status(202).json({
      started: true,
      running: true
    });
  } catch (error) {
    next(error);
  }
});
