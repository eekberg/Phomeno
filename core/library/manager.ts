import { parseFile } from 'music-metadata';
import NodeID3 from 'node-id3';
import { createHash } from 'node:crypto';
import fs from 'fs-extra';
import path from 'node:path';
import type { Release } from '../session/schema';
import { fetchDiscogsReleaseMetadata } from '../metadata/discogs';
import { LibraryIndexSchema, type LibraryEntry } from './schema';
import { fetchCoverArt, extensionForMime } from '../tagging/coverArt';
import type { MatchCandidate } from '../utils/contracts';

const sidecarFileName = '.phomeno-release.json';
const supportedAudioExtensions = new Set(['.mp3']);
const artworkFileNames = ['cover.jpg', 'cover.jpeg', 'cover.png', 'folder.jpg', 'folder.jpeg', 'folder.png', 'front.jpg', 'front.jpeg', 'front.png'];

type ImportedTrackMetadata = {
  filePath: string;
  fileName: string;
  artist: string | undefined;
  albumArtist: string | undefined;
  album: string | undefined;
  year: number | undefined;
  genre: string[] | undefined;
  label: string | undefined;
  title: string | undefined;
  duration: number;
  trackNumber: number;
  folderName: string;
  artworkData?: Uint8Array;
  artworkFormat?: string;
};

type ImportedEntryGroup = {
  groupKey: string;
  basePath: string;
  artist: string;
  album: string;
  year: number | undefined;
  label: string | undefined;
  genre: string[] | undefined;
  tracks: ImportedTrackMetadata[];
};

function createLibraryId(basePath: string, artist: string, album: string): string {
  return createHash('sha1').update(`${basePath}|${artist}|${album}`).digest('hex').slice(0, 16);
}

function sanitizeText(value: string | undefined, fallback: string): string {
  const normalized = value?.trim();
  return normalized ? normalized : fallback;
}

// Strip filesystem-unsafe characters and tidy whitespace. Targets the
// intersection of Windows / macOS / Linux constraints so the same folder name
// works regardless of where the library lives.
function sanitizeForFilesystem(value: string): string {
  return value
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 180) || 'Untitled';
}

function inferTrackNumber(fileName: string, fallback: number): number {
  const match = fileName.match(/^(\d{1,2})/);
  return match ? Number(match[1]) : fallback;
}

function normalizePath(value: string): string {
  return value.replaceAll('\\', '/');
}

function commonDirectoryPath(filePaths: string[]): string {
  const normalizedPaths = filePaths.map((filePath) => normalizePath(path.dirname(filePath)));
  if (normalizedPaths.length === 0) {
    return '';
  }

  const sharedSegments = normalizedPaths[0].split('/');
  for (const currentPath of normalizedPaths.slice(1)) {
    const currentSegments = currentPath.split('/');
    let index = 0;
    while (index < sharedSegments.length && index < currentSegments.length && sharedSegments[index] === currentSegments[index]) {
      index += 1;
    }

    sharedSegments.splice(index);
  }

  if (sharedSegments.length === 0) {
    return path.dirname(filePaths[0]);
  }

  const sharedPath = sharedSegments.join('/');
  return process.platform === 'win32' ? sharedPath.replaceAll('/', '\\') : sharedPath;
}

function mergeGenres(groups: string[][]): string[] | undefined {
  const merged = [...new Set(groups.flat().map((value) => value.trim()).filter(Boolean))];
  return merged.length > 0 ? merged : undefined;
}

function normalizePathForComparison(filePath: string): string {
  return path.resolve(filePath).replaceAll('\\', '/').toLowerCase();
}

function isWithinImportRoot(filePath: string, rootPath: string): boolean {
  const normalizedFilePath = normalizePathForComparison(filePath);
  const normalizedRootPath = normalizePathForComparison(rootPath).replace(/\/+$/, '');
  return normalizedFilePath === normalizedRootPath || normalizedFilePath.startsWith(`${normalizedRootPath}/`);
}

async function collectAudioFiles(rootPath: string): Promise<string[]> {
  const entries = await fs.readdir(rootPath, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(rootPath, entry.name);
      if (entry.isDirectory()) {
        return collectAudioFiles(fullPath);
      }

      if (!entry.isFile() || !supportedAudioExtensions.has(path.extname(entry.name).toLowerCase())) {
        return [];
      }

      return [fullPath];
    })
  );

  return nestedFiles.flat();
}

async function findArtworkPath(folderPath: string): Promise<string | undefined> {
  for (const fileName of artworkFileNames) {
    const filePath = path.join(folderPath, fileName);
    if (await fs.pathExists(filePath)) {
      return filePath;
    }
  }

  return undefined;
}

function extensionForArtworkFormat(format: string | undefined): string {
  switch (format) {
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    default:
      return '.jpg';
  }
}

async function extractEmbeddedArtwork(
  cacheDirectoryPath: string,
  entryId: string,
  trackMetadata: ImportedTrackMetadata[]
): Promise<string | undefined> {
  const picture = trackMetadata.find((track) => track.artworkData)?.artworkData;
  const pictureFormat = trackMetadata.find((track) => track.artworkData)?.artworkFormat;
  if (!picture) {
    return undefined;
  }

  await fs.ensureDir(cacheDirectoryPath);
  const targetFilePath = path.join(cacheDirectoryPath, `${entryId}${extensionForArtworkFormat(pictureFormat)}`);
  await fs.writeFile(targetFilePath, picture);
  return targetFilePath;
}

async function writeEntryTags(entry: LibraryEntry): Promise<void> {
  for (const track of entry.tracks) {
    const filePath = path.isAbsolute(track.file) ? track.file : path.join(entry.path, track.file);
    if (path.extname(filePath).toLowerCase() !== '.mp3') {
      continue;
    }

    if (!(await fs.pathExists(filePath))) {
      continue;
    }

    const trackArtist = track.artist && track.artist.trim().length > 0 ? track.artist.trim() : entry.artist;
    const updated = NodeID3.update(
      {
        title: track.title,
        // TPE1 — "Contributing artists" in Windows Explorer / most players.
        artist: trackArtist,
        // TPE2 — "Album artist" (band/orchestra). Essential for compilations so all
        // tracks group under one album entry in iTunes / Apple Music / MusicBee etc.
        performerInfo: entry.artist,
        album: entry.album,
        year: entry.year ? String(entry.year) : undefined,
        genre: entry.genre?.join('/'),
        publisher: entry.label,
        trackNumber: `${track.track_number}/${entry.tracks.length}`,
        image: entry.artworkPath
      },
      filePath
    );

    if (!updated) {
      throw new Error(`Failed to write MP3 tags for ${path.basename(filePath)}.`);
    }
  }
}

async function createEntriesFromFolder(folderPath: string, cacheDirectoryPath: string): Promise<LibraryEntry[]> {
  const audioFiles = (await collectAudioFiles(folderPath)).sort((left, right) => left.localeCompare(right));
  if (audioFiles.length === 0) {
    return [];
  }

  const trackMetadata = await Promise.all<ImportedTrackMetadata>(
    audioFiles.map(async (filePath, index) => {
      const metadata = await parseFile(filePath);
      const fileName = path.basename(filePath);
      const folderName = path.basename(path.dirname(filePath));
      const picture = metadata.common.picture?.[0];

      return {
        filePath,
        fileName,
        artist: metadata.common.artist,
        albumArtist: metadata.common.albumartist,
        album: metadata.common.album,
        year: metadata.common.year,
        genre: metadata.common.genre,
        label: metadata.common.label?.[0],
        title: metadata.common.title,
        duration: Math.round(metadata.format.duration ?? 0),
        trackNumber: metadata.common.track.no ?? inferTrackNumber(fileName, index + 1),
        folderName,
        artworkData: picture?.data,
        artworkFormat: picture?.format
      };
    })
  );

  const groups = trackMetadata.reduce<Map<string, ImportedEntryGroup>>((accumulator, track) => {
    const groupArtist = sanitizeText(track.albumArtist ?? track.artist, path.basename(path.dirname(track.filePath)) || 'Unknown Artist');
    const explicitAlbum = track.album?.trim();
    const groupAlbum = explicitAlbum ? explicitAlbum : sanitizeText(track.title, path.parse(track.fileName).name);
    const groupKey = explicitAlbum ? `${groupArtist}::${groupAlbum}` : `single::${track.filePath}`;
    const existingGroup = accumulator.get(groupKey);

    if (existingGroup) {
      existingGroup.tracks.push(track);
      if (!existingGroup.year && track.year) {
        existingGroup.year = track.year;
      }
      if (!existingGroup.label && track.label) {
        existingGroup.label = track.label;
      }
      existingGroup.genre = mergeGenres([
        existingGroup.genre ?? [],
        track.genre ?? []
      ]);
      return accumulator;
    }

    accumulator.set(groupKey, {
      groupKey,
      basePath: path.dirname(track.filePath),
      artist: groupArtist,
      album: groupAlbum,
      year: track.year,
      label: track.label,
      genre: track.genre,
      tracks: [track]
    });

    return accumulator;
  }, new Map());

  return Promise.all(
    [...groups.values()].map(async (group) => {
      const basePath = commonDirectoryPath(group.tracks.map((track) => track.filePath)) || group.basePath || folderPath;
      const entryId = createLibraryId(basePath, group.artist, group.album);
      const artworkPath = await findArtworkPath(basePath) ?? await extractEmbeddedArtwork(cacheDirectoryPath, entryId, group.tracks);

      return {
        id: entryId,
        discogs_release_id: undefined,
        artist: group.artist,
        album: group.album,
        year: group.year,
        label: group.label,
        genre: group.genre,
        path: basePath,
        artworkSeed: `${group.artist}-${group.album}`,
        artworkPath,
        tracks: [...group.tracks]
          .sort((left, right) => left.trackNumber - right.trackNumber || left.fileName.localeCompare(right.fileName))
          .map((track, index) => ({
            track_number: track.trackNumber || index + 1,
            title: sanitizeText(track.title, path.parse(track.fileName).name),
            duration: track.duration,
            file: path.relative(basePath, track.filePath)
          }))
      } satisfies LibraryEntry;
    })
  );
}

function createLibraryEntry(release: Release): LibraryEntry {
  return {
    ...release,
    id: `${release.discogs_release_id}-${release.artist}-${release.album}`,
    artworkSeed: `${release.artist}-${release.album}`
  };
}

function mergeReleaseIntoEntry(entry: LibraryEntry, release: Release): LibraryEntry {
  return {
    ...entry,
    artist: release.artist,
    album: release.album,
    year: release.year,
    label: release.label,
    genre: release.genre,
    artworkSeed: `${release.artist}-${release.album}`,
    musicbrainz_release_id: release.musicbrainz_release_id ?? entry.musicbrainz_release_id,
    catalog_number: release.catalog_number ?? entry.catalog_number,
    country: release.country ?? entry.country,
    format: release.format ?? entry.format,
    styles: release.styles ?? entry.styles,
    notes: release.notes ?? entry.notes,
    tracks: entry.tracks.map((track, index) => ({
      ...track,
      title: release.tracks[index]?.title ?? track.title
    }))
  };
}

export class LibraryManager {
  private readonly indexFilePath: string;
  private readonly artworkCacheDirectoryPath: string;
  private entries: LibraryEntry[] = [];

  constructor(indexFilePath: string) {
    this.indexFilePath = indexFilePath;
    this.artworkCacheDirectoryPath = path.join(path.dirname(indexFilePath), 'artwork-cache');
  }

  async initialize(): Promise<LibraryEntry[]> {
    if (await fs.pathExists(this.indexFilePath)) {
      const existing = await fs.readJson(this.indexFilePath);
      if (existing && Array.isArray(existing.entries)) {
        for (const entry of existing.entries) {
          if (entry && entry.discogs_release_id === 0) {
            delete entry.discogs_release_id;
          }
        }
      }
      try {
        this.entries = LibraryIndexSchema.parse(existing).entries;
      } catch (err) {
        console.warn('[library] could not parse library index, starting empty:', err);
        this.entries = [];
        await this.saveIndex();
      }
      return this.entries;
    }

    this.entries = [];
    await this.saveIndex();
    return this.entries;
  }

  getEntries(): LibraryEntry[] {
    return this.entries;
  }

  async importReleases(releases: Release[]): Promise<LibraryEntry[]> {
    for (const release of releases) {
      const exists = this.entries.some(
        (entry) => entry.discogs_release_id === release.discogs_release_id && entry.path === release.path
      );

      if (!exists) {
        this.entries.unshift(createLibraryEntry(release));
      }
    }

    await this.saveIndex();
    await Promise.all(this.entries.map((entry) => this.saveSidecar(entry)));
    return this.entries;
  }

  async upsertEntry(entry: LibraryEntry): Promise<LibraryEntry[]> {
    await writeEntryTags(entry);

    const index = this.entries.findIndex((currentEntry) => currentEntry.id === entry.id);

    if (index >= 0) {
      this.entries[index] = entry;
    } else {
      this.entries.unshift(entry);
    }

    await this.saveIndex();
    await this.saveSidecar(entry);
    return this.entries;
  }

  async importFolder(folderPath: string): Promise<LibraryEntry[]> {
    const importedEntries = await createEntriesFromFolder(folderPath, this.artworkCacheDirectoryPath);
    if (importedEntries.length === 0) {
      return this.entries;
    }

    this.entries = this.entries.filter(
      (entry) => entry.discogs_release_id || !isWithinImportRoot(entry.path, folderPath)
    );

    for (const importedEntry of importedEntries) {
      const index = this.entries.findIndex((entry) => entry.id === importedEntry.id || (entry.path === importedEntry.path && entry.artist === importedEntry.artist && entry.album === importedEntry.album));
      if (index >= 0) {
        this.entries[index] = {
          ...this.entries[index],
          ...importedEntry,
          id: this.entries[index].id,
          discogs_release_id: this.entries[index].discogs_release_id,
          artworkPath: this.entries[index].artworkPath ?? importedEntry.artworkPath
        };
      } else {
        this.entries.unshift(importedEntry);
      }
    }

    await this.saveIndex();
    await Promise.all(this.entries.map((entry) => this.saveSidecar(entry)));
    return this.entries;
  }

  async assignArtwork(entryId: string, sourceFilePath: string): Promise<LibraryEntry[]> {
    const index = this.entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) {
      return this.entries;
    }

    const currentEntry = this.entries[index];
    const extension = path.extname(sourceFilePath) || '.jpg';
    const targetFilePath = path.join(currentEntry.path, `cover${extension.toLowerCase()}`);

    await fs.ensureDir(currentEntry.path);
    await fs.copy(sourceFilePath, targetFilePath, { overwrite: true });

    this.entries[index] = {
      ...currentEntry,
      artworkPath: targetFilePath
    };

    await writeEntryTags(this.entries[index]);

    await this.saveIndex();
    await this.saveSidecar(this.entries[index]);
    return this.entries;
  }

  /**
   * Look up cover art online (Cover Art Archive / Discogs / MusicBrainz fallback)
   * for a library entry, save it next to the audio files, and embed into MP3s.
   * Returns the updated entry list. If nothing is found the entry is unchanged.
   */
  async fetchArtworkOnline(entryId: string): Promise<{ entries: LibraryEntry[]; updated: boolean; sourceUrl?: string }> {
    const index = this.entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) return { entries: this.entries, updated: false };

    const currentEntry = this.entries[index];

    // Build a candidate-shaped object so we can reuse the rip-time fetch pipeline.
    const candidate: MatchCandidate = {
      matchId: `library:${currentEntry.id}`,
      source: 'discogs',
      score: 100,
      discogsReleaseId: currentEntry.discogs_release_id ?? 0,
      musicBrainzReleaseId: currentEntry.musicbrainz_release_id,
      title: currentEntry.album,
      artist: currentEntry.artist,
      year: currentEntry.year,
      label: currentEntry.label,
      genre: currentEntry.genre,
      tracks: currentEntry.tracks.map((t) => ({
        trackNumber: t.track_number,
        title: t.title,
        duration: t.duration
      }))
    };

    const art = await fetchCoverArt(candidate);
    if (!art) return { entries: this.entries, updated: false };

    const ext = extensionForMime(art.mimeType);
    const targetFilePath = path.join(currentEntry.path, `cover.${ext}`);
    await fs.ensureDir(currentEntry.path);
    await fs.writeFile(targetFilePath, art.bytes);

    this.entries[index] = { ...currentEntry, artworkPath: targetFilePath };

    try {
      await writeEntryTags(this.entries[index]);
    } catch {
      // tag write is best-effort; on-disk cover.<ext> file is still useful
    }

    await this.saveIndex();
    await this.saveSidecar(this.entries[index]);
    return { entries: this.entries, updated: true, sourceUrl: art.sourceUrl };
  }

  async refreshFromDiscogs(entryId: string): Promise<LibraryEntry[]> {    const index = this.entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) {
      return this.entries;
    }

    const currentEntry = this.entries[index];
    if (!currentEntry.discogs_release_id) {
      return this.entries;
    }

    const refreshedRelease = await fetchDiscogsReleaseMetadata(currentEntry.discogs_release_id);
    if (!refreshedRelease) {
      return this.entries;
    }

    this.entries[index] = mergeReleaseIntoEntry(currentEntry, refreshedRelease);
    await this.saveIndex();
    await this.saveSidecar(this.entries[index]);
    return this.entries;
  }

  /**
   * Re-emit ID3 tags for every audio file in the entry from the current
   * metadata, without touching folder or file names. Useful for upgrading
   * older files written before TPE2 (album artist) was being emitted.
   */
  async rewriteTags(entryId: string): Promise<{ entries: LibraryEntry[]; written: boolean; message: string }> {
    const index = this.entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) {
      return { entries: this.entries, written: false, message: 'Entry not found.' };
    }
    try {
      await writeEntryTags(this.entries[index]);
      return { entries: this.entries, written: true, message: 'Tags rewritten for all tracks.' };
    } catch (err) {
      return {
        entries: this.entries,
        written: false,
        message: err instanceof Error ? err.message : 'Failed to rewrite tags.'
      };
    }
  }

  /**
   * Rename the entry's folder and audio files to match the current metadata.
   * Folder becomes `Year - Album` (or just `Album` if no year) and files become
   * `NN - Title.ext` — or `NN - Artist - Title.ext` when track-level artists
   * differ from the album artist (i.e. compilations). Tags are re-written
   * afterwards so on-disk filenames and embedded metadata stay in sync.
   */
  async applyMetadataToFiles(entryId: string): Promise<{ entries: LibraryEntry[]; renamed: boolean; message: string }> {
    const index = this.entries.findIndex((entry) => entry.id === entryId);
    if (index < 0) {
      return { entries: this.entries, renamed: false, message: 'Entry not found.' };
    }

    const currentEntry = this.entries[index];
    const currentFolder = currentEntry.path;
    if (!(await fs.pathExists(currentFolder))) {
      return { entries: this.entries, renamed: false, message: 'Source folder does not exist on disk.' };
    }

    const parentFolder = path.dirname(currentFolder);
    const isCompilation = currentEntry.tracks.some(
      (track) => track.artist && track.artist.trim() && track.artist.trim() !== currentEntry.artist
    );

    // --- Target folder name ---
    const folderBaseName = currentEntry.year
      ? `${currentEntry.year} - ${currentEntry.album}`
      : currentEntry.album;
    const desiredFolderName = sanitizeForFilesystem(folderBaseName);
    let targetFolder = path.join(parentFolder, desiredFolderName);

    // Avoid clobbering an unrelated existing folder.
    if (path.resolve(targetFolder) !== path.resolve(currentFolder) && (await fs.pathExists(targetFolder))) {
      let suffix = 2;
      while (await fs.pathExists(path.join(parentFolder, `${desiredFolderName} (${suffix})`))) {
        suffix += 1;
      }
      targetFolder = path.join(parentFolder, `${desiredFolderName} (${suffix})`);
    }

    const folderChanged = path.resolve(targetFolder) !== path.resolve(currentFolder);
    if (folderChanged) {
      await fs.move(currentFolder, targetFolder, { overwrite: false });
    }
    // --- Per-track filenames ---
    const trackCount = currentEntry.tracks.length;
    const padWidth = Math.max(2, String(trackCount).length);
    const renamedTracks = await Promise.all(
      currentEntry.tracks.map(async (track) => {
        const currentFileAbs = path.isAbsolute(track.file)
          ? // If sidecar path was absolute, rebase it onto the new folder via basename.
            path.join(targetFolder, path.basename(track.file))
          : path.join(targetFolder, track.file);
        const ext = path.extname(currentFileAbs) || '.mp3';
        const numberPart = String(track.track_number).padStart(padWidth, '0');
        const titlePart = sanitizeForFilesystem(track.title || `Track ${track.track_number}`);
        const artistPart = isCompilation && track.artist && track.artist.trim()
          ? sanitizeForFilesystem(track.artist.trim())
          : null;
        const newBaseName = artistPart
          ? `${numberPart} - ${artistPart} - ${titlePart}${ext}`
          : `${numberPart} - ${titlePart}${ext}`;
        let targetFileAbs = path.join(targetFolder, newBaseName);

        if (path.resolve(currentFileAbs) !== path.resolve(targetFileAbs)) {
          if (await fs.pathExists(targetFileAbs)) {
            // Collision (e.g. two tracks resolving to the same name) — disambiguate.
            const stem = path.parse(newBaseName).name;
            let suffix = 2;
            while (await fs.pathExists(path.join(targetFolder, `${stem} (${suffix})${ext}`))) {
              suffix += 1;
            }
            targetFileAbs = path.join(targetFolder, `${stem} (${suffix})${ext}`);
          }

          if (await fs.pathExists(currentFileAbs)) {
            await fs.rename(currentFileAbs, targetFileAbs);
          }
        }

        return {
          ...track,
          file: path.relative(targetFolder, targetFileAbs)
        };
      })
    );

    // --- Update artwork path if it pointed inside the old folder ---
    let nextArtworkPath = currentEntry.artworkPath;
    if (folderChanged && nextArtworkPath) {
      const relative = path.relative(currentFolder, nextArtworkPath);
      if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
        nextArtworkPath = path.join(targetFolder, relative);
      }
    }

    const updatedEntry: LibraryEntry = {
      ...currentEntry,
      path: targetFolder,
      tracks: renamedTracks,
      artworkPath: nextArtworkPath
    };
    this.entries[index] = updatedEntry;

    // Re-write tags so embedded metadata reflects the canonical names too.
    try {
      await writeEntryTags(updatedEntry);
    } catch (err) {
      console.warn('[library] tag re-write after rename failed:', err);
    }

    await this.saveIndex();
    await this.saveSidecar(updatedEntry);

    // Defensive sweep: if anything (e.g. a racing debounced upsert) re-created
    // the now-stale source folder while we were renaming, remove it as long as
    // it only contains our own sidecars / index junk and no audio files.
    if (folderChanged && (await fs.pathExists(currentFolder))) {
      try {
        const leftovers = await fs.readdir(currentFolder);
        const hasAudio = leftovers.some((name) => supportedAudioExtensions.has(path.extname(name).toLowerCase()));
        if (!hasAudio) {
          await fs.remove(currentFolder);
        }
      } catch (err) {
        console.warn('[library] could not clean up stale source folder', err);
      }
    }

    const fileRenames = renamedTracks.filter((track, i) => track.file !== currentEntry.tracks[i].file).length;
    const message = folderChanged
      ? `Folder renamed to “${path.basename(targetFolder)}”, ${fileRenames} file(s) renamed.`
      : fileRenames > 0
        ? `${fileRenames} file(s) renamed.`
        : 'Files already match metadata — nothing to do.';

    return { entries: this.entries, renamed: folderChanged || fileRenames > 0, message };
  }

  private async saveIndex(): Promise<void> {
    await fs.ensureDir(path.dirname(this.indexFilePath));
    await fs.writeJson(this.indexFilePath, { entries: this.entries }, { spaces: 2 });
  }

  private async saveSidecar(entry: LibraryEntry): Promise<void> {
    try {
      await fs.ensureDir(entry.path);
      await fs.writeJson(path.join(entry.path, `${entry.id}-${sidecarFileName}`), entry, { spaces: 2 });
    } catch {
      // Index persistence is authoritative; sidecars are best-effort until real tag writing is added.
    }
  }
}