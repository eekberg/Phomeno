import type { DiscInfo, MatchCandidate } from '../utils/contracts';
import { lookupMusicBrainzCandidates } from './musicbrainz';
import { searchDiscogsMatches } from './discogs';
import { lookupFreeDBCandidates } from './freedb';
import { rankMatches } from './matcher';

export async function lookupReleaseMatches(disc: DiscInfo, discogsToken?: string): Promise<MatchCandidate[]> {
  const [musicBrainzMatches, freedbMatches, discogsMatches] = await Promise.all([
    lookupMusicBrainzCandidates(disc),
    lookupFreeDBCandidates(disc),
    searchDiscogsMatches(disc, discogsToken)
  ]);

  // Deduplicate by matchId; if same Discogs release also appears via other sources, keep highest score.
  const merged = [...musicBrainzMatches, ...freedbMatches, ...discogsMatches].reduce<MatchCandidate[]>((acc, candidate) => {
    if (acc.some((e) => e.matchId === candidate.matchId)) {
      return acc;
    }
    if (candidate.discogsReleaseId > 0 && acc.some((e) => e.discogsReleaseId === candidate.discogsReleaseId)) {
      return acc;
    }
    acc.push(candidate);
    return acc;
  }, []);

  return rankMatches(disc, merged);
}
