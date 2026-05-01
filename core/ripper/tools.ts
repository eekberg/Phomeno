import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import os from 'node:os';

const execFileAsync = promisify(execFile);

export type ToolPurpose = 'toc' | 'rip';

export interface ToolDescriptor {
  /** Command name, must be on PATH */
  command: string;
  /** Human-readable name shown in UI */
  displayName: string;
  /** What it's used for */
  purpose: ToolPurpose;
  /** Per-distro install hints */
  install: {
    debian?: string;
    fedora?: string;
    arch?: string;
    macos?: string;
    generic?: string;
  };
  /** Notes shown to the user */
  notes?: string;
  /** Priority for selection (higher = preferred) */
  priority: number;
}

export interface DetectedTool extends ToolDescriptor {
  available: boolean;
  version?: string;
}

/**
 * Known external tools, ordered by preference within each purpose.
 * Higher priority = preferred when multiple are available.
 */
export const KNOWN_TOOLS: ToolDescriptor[] = [
  // ── TOC reading ────────────────────────────────────────────
  {
    command: 'cd-discid',
    displayName: 'cd-discid',
    purpose: 'toc',
    priority: 100,
    install: {
      debian: 'sudo apt install cd-discid',
      fedora: 'sudo dnf install cd-discid',
      arch: 'sudo pacman -S cd-discid',
      macos: 'brew install cd-discid',
      generic: 'Install cd-discid via your package manager'
    },
    notes: 'Fast and lightweight. Computes both MusicBrainz and FreeDB disc IDs.'
  },
  {
    command: 'cdrdao',
    displayName: 'cdrdao',
    purpose: 'toc',
    priority: 60,
    install: {
      debian: 'sudo apt install cdrdao',
      fedora: 'sudo dnf install cdrdao',
      arch: 'sudo pacman -S cdrdao',
      macos: 'brew install cdrdao'
    },
    notes: 'Fallback TOC reader. Slower than cd-discid.'
  },

  // ── Audio extraction ───────────────────────────────────────
  {
    command: 'cdparanoia',
    displayName: 'cdparanoia',
    purpose: 'rip',
    priority: 100,
    install: {
      debian: 'sudo apt install cdparanoia',
      fedora: 'sudo dnf install cdparanoia',
      arch: 'sudo pacman -S cdparanoia',
      macos: 'brew install cdparanoia'
    },
    notes: 'Gold standard for audio CD ripping with error correction and jitter compensation.'
  },
  {
    command: 'cdda2wav',
    displayName: 'cdda2wav',
    purpose: 'rip',
    priority: 80,
    install: {
      debian: 'sudo apt install cdda2wav',
      fedora: 'sudo dnf install cdrtools',
      arch: 'sudo pacman -S cdrtools',
      macos: 'brew install cdrtools'
    },
    notes: 'Part of cdrtools. Good alternative ripper.'
  },
  {
    command: 'icedax',
    displayName: 'icedax',
    purpose: 'rip',
    priority: 70,
    install: {
      debian: 'sudo apt install icedax',
      fedora: 'sudo dnf install icedax',
      arch: 'sudo pacman -S libcdio',
      macos: 'brew install libcdio'
    },
    notes: 'Debian fork of cdda2wav. Functionally equivalent.'
  }
];

const detectionCache = new Map<string, DetectedTool>();

async function probeTool(descriptor: ToolDescriptor): Promise<DetectedTool> {
  const cached = detectionCache.get(descriptor.command);
  if (cached) return cached;

  try {
    // Use `which` to check if it's on PATH (fast)
    await execFileAsync('which', [descriptor.command], { timeout: 2000 });

    // Try to grab a version string (best-effort)
    let version: string | undefined;
    try {
      const versionFlag = descriptor.command === 'cdparanoia' ? '-V' : '--version';
      const { stdout, stderr } = await execFileAsync(descriptor.command, [versionFlag], { timeout: 2000 });
      const output = (stdout || stderr || '').split('\n')[0]?.trim();
      if (output) version = output.slice(0, 80);
    } catch { /* version detection optional */ }

    const result: DetectedTool = { ...descriptor, available: true, version };
    detectionCache.set(descriptor.command, result);
    return result;
  } catch {
    const result: DetectedTool = { ...descriptor, available: false };
    detectionCache.set(descriptor.command, result);
    return result;
  }
}

/**
 * Probe all known tools and return their availability.
 */
export async function detectAllTools(): Promise<DetectedTool[]> {
  return Promise.all(KNOWN_TOOLS.map(probeTool));
}

/**
 * Find the best available tool for a purpose.
 * Returns null if none are installed.
 */
export async function pickTool(purpose: ToolPurpose): Promise<DetectedTool | null> {
  const candidates = KNOWN_TOOLS
    .filter((t) => t.purpose === purpose)
    .sort((a, b) => b.priority - a.priority);

  for (const candidate of candidates) {
    const probed = await probeTool(candidate);
    if (probed.available) return probed;
  }
  return null;
}

/**
 * Get install instructions appropriate for the current OS / distro.
 */
export function installHintFor(tool: ToolDescriptor): string {
  const platform = os.platform();
  if (platform === 'darwin') return tool.install.macos ?? tool.install.generic ?? '';
  if (platform === 'linux') {
    // Best effort distro detection; fall back to debian-style.
    return tool.install.debian ?? tool.install.fedora ?? tool.install.arch ?? tool.install.generic ?? '';
  }
  return tool.install.generic ?? '';
}

/**
 * Build a human-friendly multi-line message listing what's missing for a purpose.
 */
export async function describeMissing(purpose: ToolPurpose): Promise<string> {
  const candidates = KNOWN_TOOLS.filter((t) => t.purpose === purpose);
  const lines = [
    `No ${purpose === 'toc' ? 'CD table-of-contents reader' : 'CD audio ripper'} found.`,
    'Install one of the following:'
  ];
  for (const c of candidates) {
    const hint = installHintFor(c);
    lines.push(`  • ${c.displayName} — ${hint}`);
  }
  return lines.join('\n');
}

export function clearToolCache(): void {
  detectionCache.clear();
}
