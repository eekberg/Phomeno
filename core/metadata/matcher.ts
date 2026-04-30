import type { DiscInfo, MatchCandidate } from '../utils/contracts';

function titleSimilarity(left: string, right: string): number {
  const leftSet = new Set(left.toLowerCase().split(/\s+/));
  const rightTokens = right.toLowerCase().split(/\s+/);
  const shared = rightTokens.filter((token) => leftSet.has(token)).length;
  return rightTokens.length === 0 ? 0 : shared / rightTokens.length;
}

export function rankMatches(disc: DiscInfo, candidates: MatchCandidate[]): MatchCandidate[] {
  return candidates
    .map((candidate) => {
      const trackCountScore = disc.trackCount === candidate.tracks.length ? 45 : 20;
      const durationDelta = candidate.tracks.reduce((total, track, index) => {
        const discTrack = disc.tracks[index];
        return total + Math.abs((discTrack?.durationSeconds ?? track.duration) - track.duration);
      }, 0);
      const durationScore = Math.max(0, 35 - Math.round(durationDelta / 12));
      const titleScore = Math.round(titleSimilarity(disc.tracks[0]?.title ?? '', candidate.title) * 20);

      return {
        ...candidate,
        score: Math.max(candidate.score, trackCountScore + durationScore + titleScore)
      };
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, 5);
}