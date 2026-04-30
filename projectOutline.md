Great — now this is a **clean, focused product**. You’ve stripped out the unnecessary complexity and kept the powerful parts.

Here’s a **revised, concrete blueprint** based on everything we refined:

---

# 🎧 CD Ingestion Tool (Filesystem + JSON-first)

## 🎯 Core Philosophy

* Filesystem = library
* JSON = ingestion log / export layer
* Discogs = catalog reference
* ❌ No required database

---

# 1. 🧱 Final Architecture

```text
Electron (React UI)
   ↓
Node.js backend (same process)
   ↓
Modules:
  - Ripper Adapter (OS-specific)
  - Metadata (MusicBrainz + Discogs)
  - Tagging (ID3/FLAC)
  - Session Manager (JSON)
  - Export Engine
   ↓
Outputs:
  - Audio files (MP3/FLAC)
  - session.json (structured ingestion log)
   ↓
(Optional)
  - Discogs collection sync
```

---

# 2. 🧰 Tech Stack (final)

## Core

* **Electron**
* **React**
* **Node.js (TypeScript recommended)**

## Node Libraries

* `axios` or `node-fetch` → API calls
* `musicbrainz-api` (or raw HTTP)
* Discogs API (manual wrapper)
* `node-id3` or `music-metadata` → tagging
* `fluent-ffmpeg` → encoding
* `fs-extra` → filesystem ops

## External Tools (invoked via child_process)

* Windows → EAC (or similar CLI)
* macOS → XLD
* Linux → cdparanoia / whipper

---

# 3. 📁 Project Structure

```text
project/
├── electron/
│   ├── main.ts          # Electron main process
│   ├── preload.ts
│
├── renderer/ (React)
│   ├── components/
│   ├── pages/
│   │   ├── InsertDisc.tsx
│   │   ├── MatchRelease.tsx
│   │   ├── RipProgress.tsx
│   │   └── ExportView.tsx
│   └── state/
│
├── core/ (Node logic)
│   ├── ripper/
│   │   ├── index.ts
│   │   ├── windows.ts
│   │   ├── mac.ts
│   │   └── linux.ts
│   │
│   ├── metadata/
│   │   ├── musicbrainz.ts
│   │   ├── discogs.ts
│   │   └── matcher.ts
│   │
│   ├── tagging/
│   │   └── tagger.ts
│   │
│   ├── session/
│   │   ├── sessionManager.ts
│   │   └── schema.ts
│   │
│   ├── export/
│   │   ├── json.ts
│   │   ├── csv.ts
│   │   └── sql.ts
│   │
│   └── utils/
│
└── templates/
    └── default-schema.json
```

---

# 4. 🧠 Core Modules (detailed)

## 🎛️ Ripper Adapter

```ts
interface Ripper {
  detectDisc(): Promise<DiscInfo>
  rip(outputPath: string): Promise<RipResult>
}
```

Platform implementations:

* `windows.ts`
* `mac.ts`
* `linux.ts`

👉 Each wraps a native tool via `child_process`

---

## 🔍 Metadata Pipeline

```text
CD → TOC → MusicBrainz lookup
              ↓
        candidate release
              ↓
        search Discogs
              ↓
        return matches
```

Uses:

* MusicBrainz
* Discogs

---

## 🧩 Matcher Logic

Ranks results:

* track count match
* duration similarity
* title similarity

Returns:

```ts
type Match = {
  score: number
  discogsReleaseId: number
  title: string
  artist: string
}
```

---

## 🏷️ Tagging Module

Writes:

* artist
* album
* title
* year
* genre
* **discogs_release_id**
* **musicbrainz_id (optional)**

---

## 🧾 Session Manager (core feature)

Handles:

* in-memory session
* append releases
* autosave

---

# 5. 📦 JSON Schema (TypeScript)

```ts
export interface Session {
  ingestion_session: {
    id: string
    timestamp: string
  }
  releases: Release[]
}

export interface Release {
  discogs_release_id: number
  artist: string
  album: string
  year: number
  label?: string
  genre?: string[]
  path: string
  tracks: Track[]
}

export interface Track {
  track_number: number
  title: string
  duration: number
  file: string
}
```

---

# 6. 🔁 Session Flow

```text
Start session
   ↓
Insert CD
   ↓
Match release
   ↓
User confirms
   ↓
Rip + tag
   ↓
Append to session JSON
   ↓
Repeat
   ↓
Export
```

Autosave:

```ts
saveSession("./session.json")
```

---

# 7. 📤 Export Engine

## JSON (primary)

* Full schema

## CSV

Flatten:

```text
Artist, Album, Year, Track, Title
```

## SQL

Generate:

```sql
INSERT INTO tracks (...)
```

---

# 8. 🧩 Template System (your idea, structured)

## Default schema

Stored in:

```text
/templates/default-schema.json
```

## Custom templates

User can:

* Modify fields
* Save as template

---

## Example Template Mapping

```json
{
  "fields": {
    "artist": "{artist}",
    "album": "{album}",
    "year": "{year}"
  }
}
```

---

## 🧠 Future: Mapping UI

* Drag fields → target schema
* Save profiles:

  * “Radio DB format”
  * “Spreadsheet format”

---

# 9. 🖥️ UI Flow

## 1. Insert Disc

* auto-detect
* loading state

## 2. Match Release

* show 3–5 matches from Discogs
* keyboard navigation

## 3. Confirm + Options

* format (MP3/FLAC)
* checkbox:

  * add to Discogs collection

## 4. Progress

* per-track progress
* errors

## 5. Done

* “Next CD”

---

# 10. 🔌 Discogs Integration

Features:

* OAuth login
* Add release to collection

Store:

* `discogs_release_id` in:

  * tags
  * JSON

---

# 11. ⚡ Performance Considerations

* Cache API results
* Rate-limit Discogs calls
* Async ripping + metadata fetch
* Autosave session frequently

---

# 12. 🚀 MVP Scope (keep this tight)

Build ONLY:

* Single drive ripping
* Metadata lookup
* Match UI
* MP3 output
* Tagging
* JSON session export

---

# 13. 🧠 V2 Enhancements

* Discogs collection sync
* FLAC support
* Template editor UI
* Batch export formats
* Duplicate detection (via Discogs ID)

---

# 💬 Final Take

What you’ve landed on is actually very strong:

* ✔ No unnecessary DB complexity
* ✔ Clean separation of concerns
* ✔ Portable data (JSON exports)
* ✔ Cross-platform by design
* ✔ Scales from hobby → station workflow

And most importantly:

> You’re optimizing for **real human usage speed**, not theoretical perfection

---

If you want next, I can:

* write a **starter repo structure with actual code (TypeScript)**
* or build the **Discogs API wrapper + matching logic**

That’s the part where this turns from plan → working prototype very quickly.
