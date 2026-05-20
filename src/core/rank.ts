import type { RepoCandidate } from './types.js';

export function rank(candidates: RepoCandidate[]): RepoCandidate[] {
  return candidates
    .map((c) => ({ candidate: c, score: computeScore(c) }))
    .sort((a, b) => b.score - a.score)
    .map(({ candidate, score }) => ({ ...candidate, _score: score }));
}

export function computeScore(repo: RepoCandidate): number {
  const starScore = Math.min(Math.log10(Math.max(repo.stars, 1)) / 5, 1);

  const now = Date.now();
  const updated = new Date(repo.lastUpdated).getTime();
  const daysSinceUpdate = (now - updated) / (1000 * 60 * 60 * 24);
  const recencyScore = Math.max(0, 1 - daysSinceUpdate / 730);

  const licenseBonus = repo.license.category === 'permissive' ? 0.1 : 0;

  return starScore * 0.4 + recencyScore * 0.4 + licenseBonus + 0.1;
}
