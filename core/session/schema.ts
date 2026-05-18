import { z } from 'zod';

export const TrackSchema = z.object({
  track_number: z.number().int().positive(),
  title: z.string().min(1),
  // Optional per-track artist (for compilations / 'Various Artists' albums).
  // When unset, the album artist applies to the track.
  artist: z.string().optional(),
  duration: z.number().nonnegative(),
  file: z.string().min(1)
});

export const ReleaseSchema = z.object({
  // Optional: only set when the match came from Discogs. FreeDB / MusicBrainz
  // matches won't have one, and persisted sessions from earlier versions may
  // also contain 0 — accept both gracefully.
  discogs_release_id: z.number().int().nonnegative().optional(),
  artist: z.string().min(1),
  album: z.string().min(1),
  year: z.number().int().optional(),
  label: z.string().optional(),
  genre: z.array(z.string()).optional(),
  path: z.string().min(1),
  tracks: z.array(TrackSchema),
  // ── Optional advanced metadata ─────────────────────────────────────────
  // These are surfaced under the "Advanced" disclosure in the library editor
  // and are populated opportunistically by Discogs / MusicBrainz lookups.
  musicbrainz_release_id: z.string().optional(),
  catalog_number: z.string().optional(),
  country: z.string().optional(),
  format: z.string().optional(),
  styles: z.array(z.string()).optional(),
  notes: z.string().optional()
});

export const SessionSchema = z.object({
  ingestion_session: z.object({
    id: z.string().min(1),
    timestamp: z.string().min(1)
  }),
  releases: z.array(ReleaseSchema)
});

export type Track = z.infer<typeof TrackSchema>;
export type Release = z.infer<typeof ReleaseSchema>;
export type Session = z.infer<typeof SessionSchema>;