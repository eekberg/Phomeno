# Phomeno

Desktop audio digitization tool for CD ripping, vinyl and tape capture, metadata matching, and structured export. Built with Electron + React + TypeScript.

> **Pre-v1 — work in progress.** The core pipeline is functional but the feature set is not complete.

---

## What it does

- Rips CDs via OS-native tools (`cdparanoia`, `cd-discid`, Windows CDROM APIs)
- Matches releases against MusicBrainz, Discogs, and GnuDB / FreeDB
- Writes ID3 / FLAC tags and fetches cover art automatically
- Tracks ingestion sessions as structured JSON, exportable as CSV, JSON, or SQL
- Manages a local file-based library with a built-in audio player

## Tech stack

| Layer | Tech |
|---|---|
| Shell | Electron 35 (frameless window) |
| UI | React 19 + TypeScript |
| Build | Vite 6 |
| Audio metadata | `music-metadata`, `node-id3` |
| Encoding | `ffmpeg-static` |
| API clients | MusicBrainz (raw HTTP), Discogs API, GnuDB |
| Storage | JSON flat files via `electron-store` + `fs-extra` |

## Running locally

**Prerequisites:** Node.js 20+, npm

```bash
npm install
npm run dev
```

This starts the Vite dev server, TypeScript compiler (watch mode), and Electron simultaneously.

To build:

```bash
npm run build
npm start
```

## External tools (optional, for CD ripping)

CD drive access requires one of the following depending on your OS:

- **Windows** — no extra tools needed (uses native WMI)
- **macOS** — `cd-discid` (via Homebrew: `brew install cd-discid`)
- **Linux** — `cdparanoia` and `cd-discid`

The app detects which tools are available and selects the best option automatically. Vinyl/tape ingestion (import from WAV/FLAC) does not require any external tools.

## Project structure

```
electron/        Electron main process + IPC bridge
renderer/        React UI (pages, components, state, styles)
core/            Backend modules (ripper, metadata, tagging, export, library)
templates/       Default schema templates
```

## License

TBD
