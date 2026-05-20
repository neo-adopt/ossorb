import type { RepoCandidate, SearchPhaseResult, LicensePolicy } from '../core/types.js';
import { searchRepos, fetchReadmeExcerpt } from '../core/github.js';
import { rank, computeScore } from '../core/rank.js';
import { writeCache, readCache } from '../core/cache.js';
import { pickMany } from '../utils/prompt.js';
import { spinner, resultCard, dim, bold, yellow } from '../utils/ui.js';

export interface SearchOptions {
  query: string;
  language?: string;
  licensePolicy: LicensePolicy;
  maxResults: number;
}

export async function runSearch(opts: SearchOptions): Promise<SearchPhaseResult> {
  const s = spinner(`Searching OSS for "${opts.query}"...`);

  const raw = await searchRepos(opts.query, {
    language: opts.language,
    licensePolicy: opts.licensePolicy,
    maxResults: opts.maxResults * 2,
  });

  const ranked = rank(raw).slice(0, opts.maxResults);

  s.stop(`Found ${ranked.length} candidates`);

  if (ranked.length === 0) {
    console.log(`\n  ${dim('No results found. Try broadening your search.')}\n`);
    return {
      query: opts.query,
      candidates: [],
      selectedRepos: [],
      timestamp: new Date().toISOString(),
    };
  }

  const withReadmes = await enrichWithReadmes(ranked);

  presentCandidates(withReadmes);

  const selected = await confirmSelection(withReadmes);

  const result: SearchPhaseResult = {
    query: opts.query,
    candidates: withReadmes,
    selectedRepos: selected,
    timestamp: new Date().toISOString(),
  };

  await writeCache(`sessions/latest-search.json`, result);

  return result;
}

async function enrichWithReadmes(
  candidates: RepoCandidate[],
): Promise<RepoCandidate[]> {
  const s = spinner('Fetching README excerpts...');

  const enriched = await Promise.all(
    candidates.map(async (c) => {
      const excerpt = await fetchReadmeExcerpt(c.owner, c.name, 500);
      return { ...c, readmeExcerpt: excerpt };
    }),
  );

  s.stop('Loaded README excerpts');
  return enriched;
}

function presentCandidates(candidates: RepoCandidate[]): void {
  console.log('');
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const score = computeScore(c);
    console.log(
      resultCard(i + 1, c.fullName, c.description, c.stars, c.license.id, score),
    );

    if (c.readmeExcerpt) {
      const excerpt = c.readmeExcerpt
        .split('\n')
        .filter((l) => l.trim() && !l.startsWith('#'))
        .slice(0, 2)
        .join(' ')
        .slice(0, 120);
      if (excerpt) {
        console.log(`     ${dim(excerpt)}${excerpt.length >= 120 ? '...' : ''}`);
      }
    }

    if (c.topics.length > 0) {
      console.log(`     ${dim(c.topics.slice(0, 5).join(', '))}`);
    }

    console.log('');
  }
}

async function confirmSelection(candidates: RepoCandidate[]): Promise<string[]> {
  const items = candidates.map((c, i) => ({
    label: `${c.fullName} ${dim(`(${c.license.id}, ${c.stars} stars)`)}`,
    value: c.fullName,
  }));

  const selected = await pickMany(
    `${bold('Select repos to investigate')} (comma-separated numbers, or "all"):`,
    items,
  );

  if (selected.length === 0) {
    console.log(`\n  ${yellow('No repos selected.')}\n`);
  }

  return selected;
}
