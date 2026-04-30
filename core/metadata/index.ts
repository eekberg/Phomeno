import type { DiscInfo, MatchCandidate } from '../utils/contracts';
import { lookupMusicBrainzCandidates } from './musicbrainz';
import { searchDiscogsMatches } from './discogs';
import { rankMatches } from './matcher';

export async function lookupReleaseMatches(disc: DiscInfo, discogsToken?: string): Promise<MatchCandidate[]> {
  const [musicBrainzMatches, discogsMatches] = await Promise.all([
    lookupMusicBrainzCandidates(disc),
    searchDiscogsMatches(disc, discogsToken)
  ]);

  // Deduplicate: MB-only results (discogsReleaseId === 0) are always kept;
  // Discogs results are deduped by their release ID.
  const merged = [...musicBrainzMatches, ...discogsMatches].reduce<MatchCandidate[]>((acc, candidate) => {
    if (candidate.discogsReleaseId === 0) {
      acc.push(candidate);
      return acc;
    }
    if (acc.some((e) => e.discogsReleaseId === candidate.discogsReleaseId)) {
      return acc;
    }
    acc.push(candidate);
    return acc;
  }, []);

  return rankMatches(disc, merged);
}
