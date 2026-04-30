import { z } from 'zod';

export const TrackSchema = z.object({
  track_number: z.number().int().positive(),
  title: z.string().min(1),
  duration: z.number().nonnegative(),
  file: z.string().min(1)
});

export const ReleaseSchema = z.object({
  discogs_release_id: z.number().int().positive(),
  artist: z.string().min(1),
  album: z.string().min(1),
  year: z.number().int().optional(),
  label: z.string().optional(),
  genre: z.array(z.string()).optional(),
  path: z.string().min(1),
  tracks: z.array(TrackSchema)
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