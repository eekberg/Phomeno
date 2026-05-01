import { z } from 'zod';
import { ReleaseSchema } from '../session/schema';

export const LibraryEntrySchema = ReleaseSchema.extend({
  discogs_release_id: z.number().int().nonnegative().optional(),
  id: z.string().min(1),
  artworkSeed: z.string().min(1),
  artworkPath: z.string().min(1).optional()
});

export const LibraryIndexSchema = z.object({
  entries: z.array(LibraryEntrySchema)
});

export type LibraryEntry = z.infer<typeof LibraryEntrySchema>;
export type LibraryIndex = z.infer<typeof LibraryIndexSchema>;