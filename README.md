# SyncScore Pro

Generate three high-quality, emotionally aligned music scores that sync tightly to your uploaded video. Preview each option in sync with the video, select your favorite, and download WAV + MP3 plus a detailed cue-map JSON.

## Features

- **Three unique variants** per video (Cinematic, Minimalist, Energetic) — all synced to the same cue-map timing
- **Two-layer video analysis**: deterministic signals (scene cuts, motion intensity, rhythm) + multimodal narrative understanding
- **Premium sync preview**: WebAudio-based playback with drift correction (< 40ms tolerance)
- **Detailed cue-map**: beat grid, sections, hits, harmony plan, motif plan, mix automation
- **Provider-agnostic**: swap vision and music providers via env vars
- **Offline fallback**: works end-to-end without any API keys using procedural generation

## Prerequisites

- **Node.js** >= 18
- **pnpm** >= 8 (`npm install -g pnpm`)
- **FFmpeg** + **FFprobe** (must be on PATH)

### Installing FFmpeg

**macOS:**
```bash
brew install ffmpeg
```

**Windows:**
```bash
choco install ffmpeg
# or
scoop install ffmpeg
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt update && sudo apt install ffmpeg
```

**Verify:**
```bash
ffmpeg -version
ffprobe -version
```

## Quick Start

```bash
# 1. Clone and enter the project
cd syncscore-pro

# 2. Copy env file
cp .env.example .env

# 3. Install dependencies
pnpm install

# 4. Build shared package
pnpm build:shared

# 5. Start development servers (API + Web)
pnpm dev
```

The web app runs at **http://localhost:5173** and the API at **http://localhost:3001**.

## Configuration

All configuration is via environment variables in `.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `VISION_PROVIDER` | `fallback` | Vision narrator: `openai`, `gemini`, `fallback` |
| `MUSIC_PROVIDER` | `fallback` | Music generator: `stability`, `replicate`, `fallback` |
| `OPENAI_API_KEY` | — | Required if `VISION_PROVIDER=openai` |
| `GEMINI_API_KEY` | — | Required if `VISION_PROVIDER=gemini` |
| `STABILITY_API_KEY` | — | Required if `MUSIC_PROVIDER=stability` |
| `REPLICATE_API_TOKEN` | — | Required if `MUSIC_PROVIDER=replicate` |
| `REDIS_URL` | — | Optional Redis URL for BullMQ job queue |
| `STORAGE_ROOT` | `./data` | Where uploaded assets and generated files are stored |
| `MAX_DURATION_SECONDS` | `60` | Maximum video duration in seconds |
| `API_PORT` | `3001` | API server port |

### Provider Modes

**Fallback mode** (no API keys needed):
```env
VISION_PROVIDER=fallback
MUSIC_PROVIDER=fallback
```
Uses deterministic narrative analysis and FFmpeg-based procedural audio synthesis. Lower quality but fully functional.

**Premium mode** (API keys required):
```env
VISION_PROVIDER=openai
OPENAI_API_KEY=sk-...
MUSIC_PROVIDER=stability
STABILITY_API_KEY=sa-...
```
Uses GPT-4o for multimodal narrative analysis and Stability AI for music generation.

### Job Queue

**In-memory** (default, no setup):
Leave `REDIS_URL` empty. Jobs run in-process.

**BullMQ + Redis** (production):
```env
REDIS_URL=redis://localhost:6379
```
Requires a running Redis instance. Provides persistence and concurrency control.

## Project Structure

```
syncscore-pro/
├── apps/
│   ├── api/                    # Fastify API server
│   │   ├── src/
│   │   │   ├── index.ts        # Server entry point
│   │   │   ├── config.ts       # Environment configuration
│   │   │   ├── routes/         # API route handlers
│   │   │   ├── services/       # Core services (ffmpeg, analyzer, cuemap, storage)
│   │   │   ├── providers/      # Pluggable provider implementations
│   │   │   └── jobs/           # Job queue (BullMQ + in-memory)
│   │   └── tests/              # Unit + integration tests
│   └── web/                    # Vite + React + Tailwind frontend
│       └── src/
│           ├── api/            # API client
│           ├── hooks/          # Custom hooks (job polling, audio sync)
│           ├── pages/          # Upload, Processing, Results pages
│           └── components/     # Reusable UI components
├── packages/
│   └── shared/                 # Shared types + Zod schemas
│       └── src/
│           ├── types.ts        # TypeScript interfaces
│           └── schemas.ts      # Zod validation schemas
├── .env.example
├── pnpm-workspace.yaml
└── package.json
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/upload` | Upload video (multipart) |
| `POST` | `/api/analyze/:assetId` | Start analysis job |
| `POST` | `/api/generate/:assetId` | Start music generation job |
| `GET` | `/api/status/:jobId` | Poll job status |
| `GET` | `/api/asset/:assetId` | Get asset metadata + analysis + variants |
| `GET` | `/api/asset/:assetId/video` | Stream original video (range requests) |
| `GET` | `/api/audio/:assetId/:variantId` | Stream audio (range requests) |
| `GET` | `/api/cuemap/:assetId/:variantId` | Get cue-map JSON |
| `GET` | `/api/health` | Health check |

## Analysis Pipeline

### Layer 1: Deterministic Signals
- **Scene cuts**: FFmpeg scene filter with near-duplicate merging
- **Motion intensity**: Frame differencing normalized to 0..1
- **Motion peaks**: Local maxima detection with minimum spacing
- **Camera motion**: Heuristic classification (static/handheld/pan/zoom)
- **Rhythm**: BPM estimation from cut rate + motion peak frequency

### Layer 2: Multimodal Narrative
- Keyframe extraction at 2 fps
- Vision model analysis of frames for story beats, mood, and style
- Structured narrative output: logline, arc, beat sheet, style hints, instrumentation

## Cue-Map Structure

The cue-map drives music generation with:
- **Beat grid**: BPM-aligned beats with downbeat markers
- **Sections**: Named sections aligned to scene boundaries with energy levels
- **Hits**: Stingers/accents/impacts at scene cuts, motion peaks, and narrative hero moments
- **Transitions**: Risers and drops between sections
- **Harmony plan**: Key, mode, and chord progressions per section
- **Motif plan**: Thematic material assignments per section
- **Mix automation**: Density, brightness, bass, and reverb automation points

## Testing

```bash
# Run all tests
pnpm test

# Run API tests only
pnpm test:api

# Run with watch
cd apps/api && pnpm test:watch
```

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start both API and web dev servers |
| `pnpm dev:api` | Start API server only |
| `pnpm dev:web` | Start web dev server only |
| `pnpm build` | Build all packages |
| `pnpm test` | Run all tests |

## Troubleshooting

### "FFmpeg not found"
Ensure `ffmpeg` and `ffprobe` are on your system PATH. Run `ffmpeg -version` to verify.

### "No video stream found"
The uploaded file may be corrupt or not a supported format. Supported: MP4, MOV, WebM, MKV.

### Job stuck in "queued"
If using in-memory queue, check the API server console for errors. If using Redis, verify `REDIS_URL` is correct and Redis is running.

### Audio not playing in preview
The browser may block autoplay. Click the play button to start playback. Ensure the API is running and accessible.

### Provider fallback
If API keys are configured but the provider fails, the system does not auto-fallback. Set the provider to `fallback` explicitly in `.env` to use offline mode.

### Large video uploads timing out
Increase `MAX_UPLOAD_BYTES` in `.env` if needed. The default is 250MB.

## License

Private — not for redistribution.
