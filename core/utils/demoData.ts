import type { Release } from '../session/schema';
import type { DiscInfo, MatchCandidate } from './contracts';

export const demoDisc: DiscInfo = {
  discId: 'demo-disc-001',
  driveName: 'Batch Drive A',
  trackCount: 10,
  status: 'ready',
  tracks: [
    { number: 1, title: 'Neon Intro', durationSeconds: 95 },
    { number: 2, title: 'Signal Fade', durationSeconds: 241 },
    { number: 3, title: 'Tape Bloom', durationSeconds: 187 },
    { number: 4, title: 'Blue Room', durationSeconds: 214 },
    { number: 5, title: 'Midnight Queue', durationSeconds: 229 },
    { number: 6, title: 'Pulse Archive', durationSeconds: 176 },
    { number: 7, title: 'City Receiver', durationSeconds: 252 },
    { number: 8, title: 'Quiet Conveyor', durationSeconds: 203 },
    { number: 9, title: 'Glass Marker', durationSeconds: 198 },
    { number: 10, title: 'Last Broadcast', durationSeconds: 263 }
  ]
};

export const demoMatches: MatchCandidate[] = [
  {
    matchId: 'discogs:2001001',
    source: 'discogs',
    score: 96,
    discogsReleaseId: 2001001,
    title: 'Night Shift Receiver',
    artist: 'The Archive Bureau',
    year: 2004,
    label: 'North Signal',
    genre: ['Electronic', 'Ambient'],
    tracks: demoDisc.tracks.map((track) => ({
      trackNumber: track.number,
      title: track.title ?? `Track ${track.number}`,
      duration: track.durationSeconds
    }))
  },
  {
    matchId: 'discogs:2001002',
    source: 'discogs',
    score: 89,
    discogsReleaseId: 2001002,
    title: 'Receiver Studies',
    artist: 'Archive Bureau',
    year: 2006,
    label: 'Tape Current',
    genre: ['Electronic'],
    tracks: demoDisc.tracks.map((track, index) => ({
      trackNumber: track.number,
      title: index === 0 ? 'Intro / Receiver' : track.title ?? `Track ${track.number}`,
      duration: track.durationSeconds
    }))
  },
  {
    matchId: 'discogs:2001003',
    source: 'discogs',
    score: 82,
    discogsReleaseId: 2001003,
    title: 'Closed Loop Hearts',
    artist: 'North Station',
    year: 2003,
    label: 'Grey Atlas',
    genre: ['Indie', 'Electronic'],
    tracks: demoDisc.tracks.map((track) => ({
      trackNumber: track.number,
      title: track.title ?? `Track ${track.number}`,
      duration: track.durationSeconds + 2
    }))
  }
];

export const demoLibraryReleases: Release[] = [
  {
    discogs_release_id: 3100001,
    artist: 'The Archive Bureau',
    album: 'Night Shift Receiver',
    year: 2004,
    label: 'North Signal',
    genre: ['Electronic', 'Ambient'],
    path: 'C:/Users/Public/Music/DubRipper Library/The Archive Bureau/2004 - Night Shift Receiver',
    tracks: [
      { track_number: 1, title: 'Neon Intro', duration: 95, file: '01 - Neon Intro.mp3' },
      { track_number: 2, title: 'Signal Fade', duration: 241, file: '02 - Signal Fade.mp3' },
      { track_number: 3, title: 'Tape Bloom', duration: 187, file: '03 - Tape Bloom.mp3' }
    ]
  },
  {
    discogs_release_id: 3100002,
    artist: 'North Station',
    album: 'Closed Loop Hearts',
    year: 2003,
    label: 'Grey Atlas',
    genre: ['Indie', 'Electronic'],
    path: 'C:/Users/Public/Music/DubRipper Library/North Station/2003 - Closed Loop Hearts',
    tracks: [
      { track_number: 1, title: 'Late Platform', duration: 188, file: '01 - Late Platform.mp3' },
      { track_number: 2, title: 'Hollow Signal', duration: 214, file: '02 - Hollow Signal.mp3' },
      { track_number: 3, title: 'Static Bloom', duration: 201, file: '03 - Static Bloom.mp3' }
    ]
  }
];