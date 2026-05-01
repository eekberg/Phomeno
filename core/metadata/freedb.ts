import axios from 'axios';
import type { DiscInfo, MatchCandidate } from '../utils/contracts';

// GnuDB is a free CDDB-compatible service
const GNUDB_BASE = 'http://gnudb.gnudb.org/~cddb/cddb.cgi';
const USER_AGENT = 'DubRipper/0.1';

interface CDDBQueryResult {
  category: string;
  discid: string;
  artist: string;
  title: string;
}

interface CDDBReadResult {
  discid: string;
  dtitle: string;
  dyear?: string;
  dgenre?: string;
  ttitles: string[];
  extd?: string;
}

export async function lookupFreeDBCandidates(disc: DiscInfo): Promise<MatchCandidate[]> {
  if (!disc.freedbDiscId || disc.freedbDiscId === '00000000' || disc.status !== 'ready') {
    return [];
  }

  try {
    console.log(`[FreeDB] Looking up disc ID: ${disc.freedbDiscId}`);
    
    // Build track offset list for query
    // CDDB protocol expects offsets in FRAMES (sectors), not seconds!
    const offsets = disc.tracks.map(t => t.frameOffset || 0);
    
    // Total disc length in SECONDS (this one IS in seconds per spec)
    const lastTrack = disc.tracks[disc.tracks.length - 1];
    const leadOutSeconds = Math.floor((lastTrack.frameOffset || 0) / 75) + lastTrack.durationSeconds;
    const firstTrackSeconds = Math.floor((disc.tracks[0].frameOffset || 0) / 75);
    const totalLength = leadOutSeconds - firstTrackSeconds;
    
    // Query format: cmd=cddb+query+discid+numtracks+off1+off2+...+disclength
    const queryParams = [
      'cddb+query',
      disc.freedbDiscId,
      disc.trackCount.toString(),
      ...offsets.map(o => o.toString()),
      totalLength.toString()
    ].join('+');
    
    const queryUrl = `${GNUDB_BASE}?cmd=${queryParams}&hello=user+localhost+DubRipper+0.1&proto=6`;
    console.log(`[FreeDB] Query URL: ${queryUrl}`);
    
    const queryResponse = await axios.get(queryUrl, {
      headers: { 'User-Agent': USER_AGENT },
      timeout: 8000
    });

    const queryData = queryResponse.data as string;
    console.log(`[FreeDB] Query response: ${queryData.substring(0, 200)}`);
    
    // Parse CDDB response
    const lines = queryData.trim().split('\n');
    const statusLine = lines[0];
    
    // Status codes: 200 = exact match, 210/211 = multiple matches, 202 = no match
    if (!statusLine.startsWith('200') && !statusLine.startsWith('210') && !statusLine.startsWith('211')) {
      console.log('[FreeDB] No matches found');
      return [];
    }

    // Parse matches
    const matches: CDDBQueryResult[] = [];
    
    if (statusLine.startsWith('200')) {
      // Single exact match on status line
      const parts = statusLine.split(' ');
      if (parts.length >= 4) {
        matches.push({
          category: parts[1],
          discid: parts[2],
          artist: parts.slice(3).join(' ').split('/')[0].trim(),
          title: parts.slice(3).join(' ').split('/')[1]?.trim() || 'Unknown Album'
        });
      }
    } else {
      // 210 or 211: Multiple matches in subsequent lines until '.'
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line === '.') break;
        
        const parts = line.split(' ');
        if (parts.length >= 3) {
          const artistTitle = parts.slice(2).join(' ');
          const [artist, title] = artistTitle.split('/').map(s => s.trim());
          matches.push({
            category: parts[0],
            discid: parts[1],
            artist: artist || 'Unknown Artist',
            title: title || 'Unknown Album'
          });
        }
      }
    }

    console.log(`[FreeDB] Found ${matches.length} matches`);

    // Fetch full details for each match
    const candidates: MatchCandidate[] = [];
    
    for (const match of matches.slice(0, 3)) {
      try {
        const readUrl = `${GNUDB_BASE}?cmd=cddb+read+${match.category}+${match.discid}&hello=user+localhost+DubRipper+0.1&proto=6`;
        const readResponse = await axios.get(readUrl, {
          headers: { 'User-Agent': USER_AGENT },
          timeout: 8000
        });

        const readData = readResponse.data as string;
        const details = parseCDDBRead(readData);
        
        if (details) {
          const [artist, album] = details.dtitle.split('/').map(s => s.trim());
          
          candidates.push({
            matchId: `freedb:${match.category}:${match.discid}`,
            source: 'freedb',
            score: 95,
            discogsReleaseId: 0,
            title: album || details.dtitle,
            artist: artist || 'Unknown Artist',
            year: details.dyear ? parseInt(details.dyear) : undefined,
            genre: details.dgenre ? [details.dgenre] : undefined,
            notes: details.extd?.trim() || undefined,
            tracks: details.ttitles.map((title, i) => ({
              trackNumber: i + 1,
              title,
              duration: disc.tracks[i]?.durationSeconds || 0
            }))
          });
        }
      } catch (err) {
        console.error(`[FreeDB] Failed to read details for ${match.discid}:`, err);
      }
    }

    return candidates;
  } catch (err) {
    console.error('[FreeDB] Lookup error:', err);
    return [];
  }
}

function parseCDDBRead(data: string): CDDBReadResult | null {
  const lines = data.trim().split('\n');
  const statusLine = lines[0];
  
  if (!statusLine.startsWith('210')) {
    return null;
  }

  const result: CDDBReadResult = {
    discid: '',
    dtitle: 'Unknown Album',
    ttitles: []
  };

  for (const line of lines.slice(1)) {
    if (line.startsWith('#') || line.trim() === '.') continue;
    
    if (line.startsWith('DISCID=')) {
      result.discid = line.substring(7).trim();
    } else if (line.startsWith('DTITLE=')) {
      result.dtitle = line.substring(7).trim();
    } else if (line.startsWith('DYEAR=')) {
      result.dyear = line.substring(6).trim();
    } else if (line.startsWith('DGENRE=')) {
      result.dgenre = line.substring(7).trim();
    } else if (line.startsWith('TTITLE')) {
      const match = line.match(/TTITLE(\d+)=(.*)/);
      if (match) {
        const trackNum = parseInt(match[1]);
        result.ttitles[trackNum] = match[2].trim();
      }
    }
  }

  return result;
}
