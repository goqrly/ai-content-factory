# AI Content Factory

AI Content Factory is a production-oriented content automation system that generates YouTube-ready content end to end:

- Topic ideation via OpenAI or Gemini
- High-retention structured scripts
- ElevenLabs voice generation
- Stock-footage retrieval from Pexels
- Subtitle generation and FFmpeg rendering
- Thumbnail generation
- Google Drive upload
- Optional YouTube upload and scheduling
- A live Next.js operations dashboard

## Stack

- Backend: Express + TypeScript
- Dashboard: Next.js App Router + TailwindCSS + Recharts
- Storage: SQLite plus structured JSON snapshots
- Automation: GitHub Actions every 6 hours
- Media: FFmpeg, ElevenLabs, Pexels

## Repository Layout

```text
apps/
  api/        Express API, pipeline orchestration, services, persistence
  web/        Next.js dashboard
packages/
  shared/     Shared types
data/         JSON snapshots plus SQLite database
assets/
  temp/       Temporary downloaded/rendering assets
  output/     Canonical run outputs
```

## Environment Setup

Copy `.env.example` to `.env` and provide real values.

Required for the full pipeline:

- `OPENAI_KEYS` or `GEMINI_KEYS`
- `ELEVENLABS_KEYS`
- `PEXELS_API_KEY`
- `GOOGLE_DRIVE_CREDENTIALS`
- `GOOGLE_DRIVE_FOLDER_ID`
- `APP_ENCRYPTION_SECRET`
- `FFMPEG_PATH`
- `FFPROBE_PATH`

Optional:

- `YOUTUBE_CLIENT_ID`
- `YOUTUBE_CLIENT_SECRET`
- `YOUTUBE_REFRESH_TOKEN`
- `YOUTUBE_API_KEY`

Note: `YOUTUBE_API_KEY` alone is not enough for uploads. YouTube uploads require OAuth credentials, which is why the repo includes `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, and `YOUTUBE_REFRESH_TOKEN`.

## Local Development

1. Install FFmpeg and ensure `ffmpeg` and `ffprobe` are available in your shell.
2. Install dependencies:

```bash
npm install
```

3. Start the API and dashboard together:

```bash
npm run dev
```

4. Open the dashboard:

[http://localhost:3000](http://localhost:3000)

The API runs on `http://localhost:4000`.

## Commands

- `npm run dev`: starts the API and dashboard
- `npm run build`: builds the shared package, API, and dashboard
- `npm run pipeline`: runs one pipeline job from the command line
- `npm run seed`: resets JSON snapshot files

## Dashboard Features

- Total videos generated
- Daily throughput chart
- Success and failure visibility
- Provider API usage stats
- Google Drive and YouTube links
- Runtime toggles for YouTube upload and voice-only mode
- Encrypted provider key manager stored in SQLite
- Logs viewer
- Manual pipeline trigger

## Pipeline Flow

1. Generate topic
2. Generate structured script
3. Generate voice narration
4. Fetch scene-matched stock video
5. Generate subtitles
6. Render 720p video with FFmpeg transitions
7. Generate thumbnail
8. Upload primary asset to Google Drive
9. Save metadata and logs to SQLite and JSON
10. Optionally upload and schedule to YouTube

## Outputs

Each successful run updates `assets/output/` with the latest canonical assets:

- `video.mp4`
- `audio.mp3`
- `thumbnail.png`
- `subtitles.srt`
- `metadata.json`

Historical run data is persisted in:

- `data/metadata.json`
- `data/logs.json`
- `data/topics.json`
- `data/app.db`

## GitHub Actions

The workflow at [`.github/workflows/pipeline.yml`](/C:/Users/avikm/OneDrive/Desktop/YT%20Automation/.github/workflows/pipeline.yml) runs every 6 hours and can also be triggered manually. It installs FFmpeg, runs the pipeline, and uploads output artifacts even if the pipeline fails.

## Operational Notes

- The dashboard key manager stores provider keys encrypted with `APP_ENCRYPTION_SECRET`.
- ENV-provided keys remain valid fallbacks even if the dashboard vault is empty.
- If Google Drive is unavailable, the pipeline logs the failure and still records metadata for the run.
- If video rendering is disabled, the system switches to voice-only mode and uploads the audio artifact instead of a video.
