import path from 'node:path';
import { createReadStream } from 'node:fs';
import { stat, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell } from 'electron';
import { LibraryManager } from '../core/library/manager';
import { SessionManager } from '../core/session/sessionManager';
import { createRipper } from '../core/ripper';
import { lookupReleaseMatches } from '../core/metadata';
import { searchDiscogsText, fetchDiscogsReleaseMetadata } from '../core/metadata/discogs';
import { createTaggedRelease } from '../core/tagging/tagger';
import { writeCsvExport } from '../core/export/csv';
import { writeJsonExport } from '../core/export/json';
import { writeSqlExport } from '../core/export/sql';
import type { LibraryEntry } from '../core/library/schema';
import type { ExportFormat, MatchCandidate, RipOptions, RipProgressEvent } from '../core/utils/contracts';

let mainWindow: BrowserWindow | null = null;
const ripper = createRipper();
const sessionManager = new SessionManager(path.join(app.getPath('userData'), 'sessions', 'active-session.json'));
const libraryManager = new LibraryManager(path.join(app.getPath('userData'), 'library', 'library-index.json'));
const devServerUrl = process.env.PHOMENO_DEV_SERVER_URL;

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'phomeno-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
]);

function registerMediaProtocol() {
  protocol.handle('phomeno-media', async (request) => {
    const url = new URL(request.url);
    const encodedPath = `${url.host}${url.pathname}`.replace(/^local\//, '');
    const filePath = decodeURIComponent(encodedPath);

    const fileStats = await stat(filePath);
    const totalSize = fileStats.size;
    const rangeHeader = request.headers.get('range');
    const contentType = resolveMediaContentType(filePath);

    if (!rangeHeader) {
      if (request.method === 'HEAD') {
        return new Response(null, {
          status: 200,
          headers: {
            'accept-ranges': 'bytes',
            'content-length': String(totalSize),
            'content-type': contentType
          }
        });
      }

      const stream = Readable.toWeb(createReadStream(filePath));
      return new Response(stream, {
        status: 200,
        headers: {
          'accept-ranges': 'bytes',
          'content-length': String(totalSize),
          'content-type': contentType
        }
      });
    }

    const parsedRange = parseByteRange(rangeHeader, totalSize);
    if (!parsedRange) {
      return new Response(null, {
        status: 416,
        headers: {
          'accept-ranges': 'bytes',
          'content-range': `bytes */${totalSize}`
        }
      });
    }

    const { start, end } = parsedRange;
    const chunkSize = end - start + 1;

    if (request.method === 'HEAD') {
      return new Response(null, {
        status: 206,
        headers: {
          'accept-ranges': 'bytes',
          'content-length': String(chunkSize),
          'content-range': `bytes ${start}-${end}/${totalSize}`,
          'content-type': contentType
        }
      });
    }

    const partialStream = Readable.toWeb(createReadStream(filePath, { start, end }));
    return new Response(partialStream, {
      status: 206,
      headers: {
        'accept-ranges': 'bytes',
        'content-length': String(chunkSize),
        'content-range': `bytes ${start}-${end}/${totalSize}`,
        'content-type': contentType
      }
    });
  });
}

function parseByteRange(rangeHeader: string, totalSize: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) {
    return null;
  }

  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) {
    return null;
  }

  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return null;
    }

    const start = Math.max(totalSize - suffixLength, 0);
    return { start, end: totalSize - 1 };
  }

  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : totalSize - 1;

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start || start >= totalSize) {
    return null;
  }

  return { start, end: Math.min(end, totalSize - 1) };
}

function resolveMediaContentType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();

  if (extension === '.mp3') {
    return 'audio/mpeg';
  }

  if (extension === '.flac') {
    return 'audio/flac';
  }

  if (extension === '.wav') {
    return 'audio/wav';
  }

  if (extension === '.ogg') {
    return 'audio/ogg';
  }

  if (extension === '.jpg' || extension === '.jpeg') {
    return 'image/jpeg';
  }

  if (extension === '.png') {
    return 'image/png';
  }

  if (extension === '.webp') {
    return 'image/webp';
  }

  return 'application/octet-stream';
}

async function createMainWindow(): Promise<void> {
  await sessionManager.initialize();
  await libraryManager.initialize();

  const iconBase = path.join(__dirname, '../../assets/icons/icons');
  const icon =
    process.platform === 'win32'
      ? path.join(iconBase, 'win/icon.ico')
      : process.platform === 'darwin'
        ? path.join(iconBase, 'mac/icon.icns')
        : path.join(iconBase, 'png/512x512.png');

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 920,
    minWidth: 1100,
    minHeight: 760,
    title: 'Phomeno',
    icon,
    backgroundColor: '#121826',
    frame: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (devServerUrl) {
    await mainWindow.loadURL(devServerUrl);
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url);
    return { action: 'deny' };
  });

  const emitWindowState = () => {
    mainWindow?.webContents.send('window:state', { isMaximized: Boolean(mainWindow?.isMaximized()) });
  };

  mainWindow.on('maximize', emitWindowState);
  mainWindow.on('unmaximize', emitWindowState);
  mainWindow.on('enter-full-screen', emitWindowState);
  mainWindow.on('leave-full-screen', emitWindowState);
}

function emitRipProgress(progress: RipProgressEvent) {
  mainWindow?.webContents.send('rip:progress', progress);
}

async function performRip(candidate: MatchCandidate, options: RipOptions) {
  emitRipProgress({ phase: 'initializing', message: 'Preparing rip session', progress: 2 });

  const tempDir = await mkdtemp(path.join(tmpdir(), 'phomeno-'));

  try {
    await ripper.rip(tempDir, options, (event) => emitRipProgress(event));

    emitRipProgress({ phase: 'tagging', message: 'Writing files and tags', progress: 92 });
    const release = await createTaggedRelease(candidate, options, tempDir);
    await sessionManager.appendRelease(release);
    await libraryManager.importReleases([release]);
    emitRipProgress({ phase: 'complete', message: 'Release added to session', progress: 100 });
    return sessionManager.getSession();
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

ipcMain.handle('session:get', async () => sessionManager.getSession());
ipcMain.handle('session:summary', async () => sessionManager.getSummary());
ipcMain.handle('library:list', async () => libraryManager.getEntries());
ipcMain.handle('library:upsert', async (_event, entry: LibraryEntry) => libraryManager.upsertEntry(entry));
ipcMain.handle('library:import-folder', async () => {
  const result = mainWindow
    ? await dialog.showOpenDialog(mainWindow, {
        title: 'Choose library folder',
        properties: ['openDirectory', 'createDirectory']
      })
    : await dialog.showOpenDialog({
        title: 'Choose library folder',
        properties: ['openDirectory', 'createDirectory']
      });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  const chosenPath = result.filePaths[0];
  const entries = await libraryManager.importFolder(chosenPath);
  return { path: chosenPath, entries };
});
ipcMain.handle('library:pick-artwork', async (_event, entryId: string) => {
  const result = mainWindow
    ? await dialog.showOpenDialog(mainWindow, {
        title: 'Choose cover art',
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
      })
    : await dialog.showOpenDialog({
    title: 'Choose cover art',
    properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'webp'] }]
      });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return libraryManager.assignArtwork(entryId, result.filePaths[0]);
});
ipcMain.handle('library:refresh-discogs', async (_event, entryId: string) => libraryManager.refreshFromDiscogs(entryId));
ipcMain.handle('library:fetch-artwork', async (_event, entryId: string) => libraryManager.fetchArtworkOnline(entryId));
ipcMain.handle('library:apply-metadata-to-files', async (_event, entryId: string) =>
  libraryManager.applyMetadataToFiles(entryId)
);
ipcMain.handle('library:rewrite-tags', async (_event, entryId: string) => libraryManager.rewriteTags(entryId));
ipcMain.handle('app:default-library-root', async () => path.join(app.getPath('music'), 'DubRipper Library'));
ipcMain.handle('app:pick-directory', async (_event, currentPath?: string) => {
  const dialogOptions: Electron.OpenDialogOptions = {
    title: 'Choose library folder',
    properties: ['openDirectory', 'createDirectory'],
    defaultPath: currentPath && currentPath.length > 0 ? currentPath : app.getPath('music')
  };
  const result = mainWindow
    ? await dialog.showOpenDialog(mainWindow, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions);

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return result.filePaths[0];
});
ipcMain.handle('app:reveal-path', async (_event, target: string) => {
  if (!target) return false;
  try {
    await shell.openPath(target);
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle('session:reset', async () => sessionManager.reset());
ipcMain.handle('disc:detect', async () => ripper.detectDisc());
ipcMain.handle('tools:detect', async () => {
  const { detectAllTools, installHintFor } = await import('../core/ripper/tools');
  const tools = await detectAllTools();
  return tools.map((t) => ({
    command: t.command,
    displayName: t.displayName,
    purpose: t.purpose,
    available: t.available,
    version: t.version,
    priority: t.priority,
    notes: t.notes,
    installHint: installHintFor(t)
  }));
});
ipcMain.handle('metadata:lookup', async (_event, disc, options: RipOptions) =>
  lookupReleaseMatches(disc, options?.discogsToken)
);
ipcMain.handle('discogs:search', async (_event, query: string, token: string) =>
  searchDiscogsText(query, token || undefined)
);
ipcMain.handle('discogs:fetch-release', async (_event, releaseId: number, token: string) =>
  fetchDiscogsReleaseMetadata(releaseId, token || undefined)
);
ipcMain.handle('rip:start', async (_event, candidate: MatchCandidate, options: RipOptions) => performRip(candidate, options));
ipcMain.handle('export:write', async (_event, format: ExportFormat) => {
  const session = sessionManager.getSession();
  const exportDir = path.join(app.getPath('documents'), 'Phomeno Exports');
  const baseName = `${session.ingestion_session.id}.${format}`;
  const filePath = path.join(exportDir, baseName);

  if (format === 'json') {
    await writeJsonExport(session, filePath);
  } else if (format === 'csv') {
    await writeCsvExport(session, filePath);
  } else {
    await writeSqlExport(session, filePath);
  }

  return { format, filePath };
});
ipcMain.handle('window:minimize', () => {
  mainWindow?.minimize();
});
ipcMain.handle('window:toggle-maximize', () => {
  if (!mainWindow) {
    return { isMaximized: false };
  }

  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow.maximize();
  }

  return { isMaximized: mainWindow.isMaximized() };
});
ipcMain.handle('window:get-state', () => ({ isMaximized: Boolean(mainWindow?.isMaximized()) }));
ipcMain.handle('window:close', () => {
  app.quit();
});

ipcMain.handle('window:toggle-devtools', () => {
  mainWindow?.webContents.toggleDevTools();
});

app.whenReady().then(async () => {
  registerMediaProtocol();
  await createMainWindow();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    void createMainWindow();
  }
});