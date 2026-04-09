import fs from "node:fs";
import crypto from "node:crypto";

import Database from "better-sqlite3";
import type { ApiUsageMetric, DashboardPayload, PipelineLogEntry, PipelineOutput, PipelineSettings, ProviderName } from "@ai-content-factory/shared";

import { appEnv } from "./env.js";
import { dataDirectory, databasePath, logsPath, metadataPath, topicsPath } from "./paths.js";

export interface ProviderKeyRecord {
  id: number;
  provider: ProviderName;
  label: string;
  encryptedKey: string;
  createdAt: string;
  updatedAt: string;
}

const encrypt = (value: string): string => {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash("sha256").update(appEnv.APP_ENCRYPTION_SECRET).digest();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
};

const decrypt = (value: string): string => {
  const payload = Buffer.from(value, "base64");
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const encrypted = payload.subarray(28);
  const key = crypto.createHash("sha256").update(appEnv.APP_ENCRYPTION_SECRET).digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8");
};

const ensureJsonFile = (filePath: string, fallback: unknown) => {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(fallback, null, 2), "utf8");
  }
};

class DatabaseService {
  private readonly db: Database.Database;

  constructor() {
    fs.mkdirSync(dataDirectory, { recursive: true });
    ensureJsonFile(metadataPath, []);
    ensureJsonFile(logsPath, []);
    ensureJsonFile(topicsPath, []);

    this.db = new Database(databasePath);
    this.db.pragma("journal_mode = WAL");
    this.initialize();
  }

  private initialize() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        enable_youtube_upload INTEGER NOT NULL,
        enable_video_rendering INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS provider_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        provider TEXT NOT NULL,
        label TEXT NOT NULL,
        encrypted_key TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pipeline_runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        run_id TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        payload_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pipeline_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        log_id TEXT NOT NULL UNIQUE,
        run_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TEXT NOT NULL,
        details_json TEXT
      );

      CREATE TABLE IF NOT EXISTS api_usage (
        provider TEXT PRIMARY KEY,
        request_count INTEGER NOT NULL DEFAULT 0,
        failure_count INTEGER NOT NULL DEFAULT 0,
        last_used_at TEXT
      );
    `);

    const existing = this.db.prepare("SELECT 1 FROM settings WHERE id = 1").get();
    if (!existing) {
      const now = new Date().toISOString();
      this.db
        .prepare(
          `
            INSERT INTO settings (id, enable_youtube_upload, enable_video_rendering, created_at, updated_at)
            VALUES (1, ?, ?, ?, ?)
          `
        )
        .run(
          appEnv.DEFAULT_ENABLE_YOUTUBE_UPLOAD ? 1 : 0,
          appEnv.DEFAULT_ENABLE_VIDEO_RENDERING ? 1 : 0,
          now,
          now
        );
    }
  }

  getSettings(): PipelineSettings {
    const row = this.db
      .prepare("SELECT enable_youtube_upload, enable_video_rendering FROM settings WHERE id = 1")
      .get() as { enable_youtube_upload: number; enable_video_rendering: number };

    return {
      enableYouTubeUpload: Boolean(row.enable_youtube_upload),
      enableVideoRendering: Boolean(row.enable_video_rendering)
    };
  }

  updateSettings(input: Partial<PipelineSettings>): PipelineSettings {
    const current = this.getSettings();
    const next = {
      enableYouTubeUpload: input.enableYouTubeUpload ?? current.enableYouTubeUpload,
      enableVideoRendering: input.enableVideoRendering ?? current.enableVideoRendering
    };

    this.db
      .prepare(
        `
          UPDATE settings
          SET enable_youtube_upload = ?, enable_video_rendering = ?, updated_at = ?
          WHERE id = 1
        `
      )
      .run(next.enableYouTubeUpload ? 1 : 0, next.enableVideoRendering ? 1 : 0, new Date().toISOString());

    return next;
  }

  getProviderKeyRecords(provider?: ProviderName): ProviderKeyRecord[] {
    const rows = provider
      ? this.db.prepare("SELECT * FROM provider_keys WHERE provider = ? ORDER BY id DESC").all(provider)
      : this.db.prepare("SELECT * FROM provider_keys ORDER BY id DESC").all();

    return rows as ProviderKeyRecord[];
  }

  getProviderKeys(provider: ProviderName, envFallback: string[]): string[] {
    const encryptedKeys = this.getProviderKeyRecords(provider).map((row) => decrypt(row.encryptedKey));
    return [...encryptedKeys, ...envFallback];
  }

  addProviderKey(provider: ProviderName, key: string, label?: string): ProviderKeyRecord {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(
        `
          INSERT INTO provider_keys (provider, label, encrypted_key, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?)
        `
      )
      .run(provider, label ?? `${provider}-${now.slice(0, 19)}`, encrypt(key), now, now);

    return this.db.prepare("SELECT * FROM provider_keys WHERE id = ?").get(result.lastInsertRowid) as ProviderKeyRecord;
  }

  removeProviderKey(id: number) {
    this.db.prepare("DELETE FROM provider_keys WHERE id = ?").run(id);
  }

  recordUsage(provider: ProviderName, success: boolean) {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO api_usage (provider, request_count, failure_count, last_used_at)
          VALUES (?, 1, ?, ?)
          ON CONFLICT(provider) DO UPDATE SET
            request_count = api_usage.request_count + 1,
            failure_count = api_usage.failure_count + excluded.failure_count,
            last_used_at = excluded.last_used_at
        `
      )
      .run(provider, success ? 0 : 1, now);
  }

  getUsage(): ApiUsageMetric[] {
    return this.db
      .prepare(
        `
          SELECT provider, request_count AS requestCount, failure_count AS failureCount, last_used_at AS lastUsedAt
          FROM api_usage
          ORDER BY provider ASC
        `
      )
      .all() as ApiUsageMetric[];
  }

  recordLog(entry: PipelineLogEntry) {
    this.db
      .prepare(
        `
          INSERT OR REPLACE INTO pipeline_logs (log_id, run_id, stage, level, message, created_at, details_json)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `
      )
      .run(
        entry.id,
        entry.runId,
        entry.stage,
        entry.level,
        entry.message,
        entry.createdAt,
        entry.details ? JSON.stringify(entry.details) : null
      );
    this.syncJsonSnapshots();
  }

  getLogs(limit = 100): PipelineLogEntry[] {
    const rows = this.db
      .prepare(
        `
          SELECT log_id AS id, run_id AS runId, stage, level, message, created_at AS createdAt, details_json AS detailsJson
          FROM pipeline_logs
          ORDER BY created_at DESC
          LIMIT ?
        `
      )
      .all(limit) as Array<{
        id: string;
        runId: string;
        stage: PipelineLogEntry["stage"];
        level: PipelineLogEntry["level"];
        message: string;
        createdAt: string;
        detailsJson: string | null;
      }>;

    return rows.map((row) => ({
      id: row.id,
      runId: row.runId,
      stage: row.stage,
      level: row.level,
      message: row.message,
      createdAt: row.createdAt,
      details: row.detailsJson ? (JSON.parse(row.detailsJson) as Record<string, unknown>) : undefined
    }));
  }

  recordRun(run: PipelineOutput) {
    this.db
      .prepare(
        `
          INSERT OR REPLACE INTO pipeline_runs (run_id, status, created_at, payload_json)
          VALUES (?, ?, ?, ?)
        `
      )
      .run(run.runId, run.status, run.createdAt, JSON.stringify(run));
    this.syncJsonSnapshots();
  }

  getRuns(limit = 25): PipelineOutput[] {
    const rows = this.db
      .prepare(
        `
          SELECT payload_json AS payloadJson
          FROM pipeline_runs
          ORDER BY created_at DESC
          LIMIT ?
        `
      )
      .all(limit) as Array<{ payloadJson: string }>;

    return rows.map((row) => JSON.parse(row.payloadJson) as PipelineOutput);
  }

  getVideosPerDay(days = 14) {
    return this.db
      .prepare(
        `
          SELECT substr(created_at, 1, 10) AS date, COUNT(*) AS count
          FROM pipeline_runs
          WHERE created_at >= datetime('now', ?)
          GROUP BY substr(created_at, 1, 10)
          ORDER BY date ASC
        `
      )
      .all(`-${days} days`) as Array<{ date: string; count: number }>;
  }

  getDashboardPayload(): DashboardPayload {
    const runs = this.getRuns(30);
    const logs = this.getLogs(150);
    const usage = this.getUsage();
    const totals = {
      videosGenerated: runs.filter((run) => Boolean(run.videoPath)).length,
      successfulRuns: runs.filter((run) => run.status === "success").length,
      failedRuns: runs.filter((run) => run.status === "failed").length
    };

    const providerKeyCounts = this.getProviderKeyRecords().reduce<Record<string, number>>((acc, row) => {
      acc[row.provider] = (acc[row.provider] ?? 0) + 1;
      return acc;
    }, {});

    return {
      totals,
      videosPerDay: this.getVideosPerDay(),
      usage,
      runs,
      logs,
      settings: this.getSettings(),
      providerKeyCounts
    };
  }

  private syncJsonSnapshots() {
    const runs = this.getRuns(500);
    const logs = this.getLogs(500);
    const topics = runs.map((run) => run.topic);
    fs.writeFileSync(metadataPath, JSON.stringify(runs, null, 2), "utf8");
    fs.writeFileSync(logsPath, JSON.stringify(logs, null, 2), "utf8");
    fs.writeFileSync(topicsPath, JSON.stringify(topics, null, 2), "utf8");
  }
}

export const database = new DatabaseService();
