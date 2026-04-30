This is actually a pretty coherent product now—you’ve naturally converged on a **pipeline UI**, not an editor, which is exactly what keeps scope under control.

I’ll break this into two parts:

1. **Product / UI layout (how the app should feel)**
2. **Practical dependency stack (Electron + React + Node)**

---

# 1. App layout (clean pipeline model)

You’re essentially building **3 distinct modes + 1 shared workflow engine**.

---

## A. Entry screen: “New Digitization”

Two primary actions:

### 1. Import master file

* WAV / FLAC / AIFF
* Drag & drop

### 2. Record in app

* Select input device
* Big “Start Recording” button
* Shows live waveform + level meter

👉 Output of both paths:

> A single “Side Recording Session”

---

## B. Session setup screen (metadata + source binding)

This is where Discogs comes in.

### Components:

* “Search release” (Discogs lookup)
* Auto-fill:

  * Album name
  * Artist
  * Track list
  * Durations
* Manual override toggle

### Result:

* Track blueprint (expected structure)
* Side A / Side B grouping (important for vinyl)

---

## C. Processing configuration (your “smart defaults” layer)

This is where your philosophy lives.

### Global toggles (NOT per-track):

* Click/pop removal intensity

  * Off / Light / Balanced / Strong
* Silence sensitivity (for detection)

  * Low / Medium / High
* Normalization mode

  * Off
  * Album loudness (default)
* Split aggressiveness

  * Conservative / Balanced / Strict

👉 Important:
These apply to the whole recording, not individual tracks.

---

## D. Waveform editor (the only “editor” screen)

This is the core UI.

### Displays:

* Full waveform (Side A or B)
* Overlay:

  * Discogs-derived markers (expected)
  * Auto-detected silence markers

### User actions:

* Drag markers
* Add / delete markers
* Zoom in/out
* Preview segment (play from marker ± few seconds)

👉 This is NOT Audacity:

* No free selection tools
* No destructive edits
* Only marker manipulation

---

## E. Export screen

### Output options:

* FLAC (primary)
* MP3 (optional batch export)

### Per track output:

* Title (from Discogs, editable)
* Artist / album auto-filled
* Export folder structure:

  ```
  Artist / Album / Track #
  ```

---

# 2. Processing pipeline (backend model)

You should think of it as a **linear job queue**:

```
Input → Preprocess → Analyze → Split → Export
```

---

## Step 1: Preprocess

* Convert everything to PCM WAV internally

Tooling:

* FFmpeg

Tasks:

* Decode input
* Normalize sample rate (e.g. 44.1kHz)
* Trim DC offset

---

## Step 2: Analysis

* RMS / amplitude envelope generation
* Silence detection (windowed analysis)
* Optional click detection pass

Output:

* Candidate marker list

---

## Step 3: Structure merge

* Take Discogs timings
* Apply windowed correction against analysis results

Output:

* Final marker positions

---

## Step 4: Splitting

* Cut audio into segments

Tools:

* FFmpeg segment filter OR SoX split

---

## Step 5: Export

* Encode:

  * FLAC (lossless archive)
  * MP3 (optional)

---

# 3. Suggested dependency stack

## Core app shell

* Electron (desktop runtime)
* React (UI)
* TypeScript (strongly recommended)

---

## Audio processing

### Mandatory backbone:

* FFmpeg

  * decoding / encoding
  * splitting
  * normalization (loudnorm)

---

### Optional but useful:

* `fluent-ffmpeg` (Node wrapper)
* `sox` (SoX CLI for audio analysis tasks)

---

## Waveform rendering

* `wavesurfer.js`

  * waveform display
  * region markers
  * zoom + playback sync

Optional plugins:

* Regions plugin (critical)
* Timeline plugin

---

## Audio analysis (Node side)

* `audio-decode` (PCM decoding if needed)
* `fft-js` or `aubio` bindings (optional for advanced detection)
* Custom RMS/silence detection (often simplest)

---

## Device input (recording)

Pick one:

### Option A (simpler, recommended MVP)

* Use OS-level capture via Electron
* Or rely on external recording → import WAV

### Option B (advanced)

* `naudiodon` (PortAudio bindings)
* Gives direct input device control

---

## Metadata / Discogs

* Discogs API client:

  * `discogs-client` (Node wrapper)
* Optional caching layer (important for UX)

---

## File system + job control

* Native Node `fs`
* Job queue:

  * `bullmq` (Redis-based) OR simple in-memory queue for MVP

---

## UI helpers

* Zustand or Redux Toolkit (state management)
* React Query (if you cache metadata calls)

---

# 4. Architecture suggestion (important)

Keep this separation clean:

### Renderer (React)

* Waveform UI
* Marker editing
* Metadata display

### Main process (Electron / Node)

* FFmpeg calls
* File IO
* Discogs API
* Job queue

👉 Never run audio processing in the renderer.

---

# 5. The key design insight (this keeps it from exploding)

Your mental model should be:

> **UI only edits markers + settings
> backend only processes files**

If you ever find yourself:

* editing audio in React
* or building per-track effect chains
  you’ve gone too far.

---

# Bottom line

What you’re building is not a DAW and not a ripper.

It’s:

> **A guided audio digitization pipeline with intelligent marker inference**

And your architecture now correctly reflects that.

---

If you want next step, I can:

* turn this into a **real folder structure (Electron + React + Node)**
* or sketch the **exact data model for sessions, tracks, and markers** so everything stays consistent as the app grows.
