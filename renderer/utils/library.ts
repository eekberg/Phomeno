import type { LibraryEntry } from '../../core/library/schema';

export function initialsFor(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) {
    return 'MU';
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function artworkStyle(seed: string) {
  let total = 0;
  for (const character of seed) {
    total += character.charCodeAt(0);
  }
  const hue = total % 360;
  return {
    background: `linear-gradient(145deg, hsl(${hue} 52% 34%), hsl(${(hue + 45) % 360} 48% 16%))`
  };
}

export function fileSource(filePath: string): string {
  return `dubripper-media://local/${encodeURIComponent(filePath)}`;
}

export function artworkSource(entry: { artworkPath?: string }): string | null {
  if (!entry.artworkPath) {
    return null;
  }
  return fileSource(entry.artworkPath);
}

export function trackSource(entry: LibraryEntry, relativeOrAbsolutePath: string): string {
  const absolutePath = /^[a-zA-Z]:[\\/]/.test(relativeOrAbsolutePath)
    ? relativeOrAbsolutePath
    : `${entry.path.replace(/[\\/]$/, '')}/${relativeOrAbsolutePath.replaceAll('\\', '/')}`;
  return fileSource(absolutePath);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const wholeSeconds = Math.floor(seconds);
  return `${Math.floor(wholeSeconds / 60)}:${String(wholeSeconds % 60).padStart(2, '0')}`;
}
