import { Octokit } from 'octokit';
import type {
  RepoCandidate,
  License,
  LicensePolicy,
  FileTreeEntry,
} from './types.js';
import { classify, allowedLicenseKeywords, isAllowed } from './license.js';

let _octokit: Octokit | null = null;

function octokit(): Octokit {
  if (!_octokit) {
    _octokit = new Octokit({ auth: process.env.GITHUB_TOKEN });
  }
  return _octokit;
}

// ── Repo Search ──

export async function searchRepos(
  query: string,
  opts: { language?: string; licensePolicy?: LicensePolicy; maxResults?: number },
): Promise<RepoCandidate[]> {
  const policy = opts.licensePolicy ?? 'permissive';
  const max = opts.maxResults ?? 5;
  const licenseKeywords = allowedLicenseKeywords(policy);

  if (licenseKeywords.length > 0) {
    return searchWithLicenseFilter(query, opts.language, licenseKeywords, max, policy);
  }

  return searchUnfiltered(query, opts.language, max);
}

async function searchWithLicenseFilter(
  query: string,
  language: string | undefined,
  licenseKeywords: string[],
  maxResults: number,
  policy: LicensePolicy,
): Promise<RepoCandidate[]> {
  const seen = new Set<string>();
  const results: RepoCandidate[] = [];

  for (const lk of licenseKeywords) {
    const parts = [query];
    if (language) parts.push(`language:${language}`);
    parts.push(`license:${lk}`);

    try {
      const { data } = await octokit().rest.search.repos({
        q: parts.join(' '),
        sort: 'stars',
        order: 'desc',
        per_page: Math.min(maxResults, 10),
      });

      for (const item of data.items) {
        if (seen.has(item.full_name)) continue;
        seen.add(item.full_name);
        const candidate = mapRepoCandidate(item);
        if (isAllowed(candidate.license.id, policy)) {
          results.push(candidate);
        }
      }
    } catch {
      // Rate limit or API error — continue with other licenses
    }
  }

  return results;
}

async function searchUnfiltered(
  query: string,
  language: string | undefined,
  maxResults: number,
): Promise<RepoCandidate[]> {
  const parts = [query];
  if (language) parts.push(`language:${language}`);

  const { data } = await octokit().rest.search.repos({
    q: parts.join(' '),
    sort: 'stars',
    order: 'desc',
    per_page: maxResults,
  });

  return data.items.map(mapRepoCandidate);
}

function mapRepoCandidate(item: Record<string, any>): RepoCandidate {
  const licenseInfo = item.license;
  const license: License = licenseInfo?.spdx_id
    ? classify(licenseInfo.spdx_id)
    : { id: 'unknown', name: 'Unknown', spdxId: 'NOASSERTION', category: 'copyleft' as LicensePolicy };

  return {
    owner: item.owner?.login ?? '',
    name: item.name ?? '',
    fullName: item.full_name ?? '',
    description: item.description ?? '',
    url: item.html_url ?? '',
    stars: item.stargazers_count ?? 0,
    license,
    lastUpdated: item.updated_at ?? '',
    language: item.language ?? '',
    topics: item.topics ?? [],
    readmeExcerpt: '',
    defaultBranch: item.default_branch ?? 'main',
  };
}

// ── README ──

export async function fetchReadme(owner: string, repo: string): Promise<string> {
  try {
    const { data } = await octokit().rest.repos.getReadme({ owner, repo });
    if ('content' in data && typeof data.content === 'string') {
      return Buffer.from(data.content, 'base64').toString('utf-8');
    }
  } catch {
    // No README found
  }
  return '';
}

export async function fetchReadmeExcerpt(
  owner: string,
  repo: string,
  maxChars: number = 500,
): Promise<string> {
  const full = await fetchReadme(owner, repo);
  if (full.length <= maxChars) return full;
  return full.slice(0, maxChars) + '...';
}

// ── File Tree ──

export async function fetchFileTree(
  owner: string,
  repo: string,
  commitOrBranch: string = 'HEAD',
): Promise<FileTreeEntry[]> {
  const ref = commitOrBranch === 'HEAD' ? await resolveHead(owner, repo) : commitOrBranch;

  const { data } = await octokit().rest.git.getTree({
    owner,
    repo,
    tree_sha: ref,
    recursive: 'true',
  });

  return data.tree
    .filter((item: any) => item.path && item.type)
    .map((item: any) => ({
      path: item.path as string,
      type: item.type === 'tree' ? 'dir' as const : 'file' as const,
      size: item.size as number | undefined,
    }));
}

// ── File Content ──

export async function fetchBlob(owner: string, repo: string, path: string): Promise<string> {
  const { data } = await octokit().rest.repos.getContent({ owner, repo, path });

  if ('content' in data && typeof data.content === 'string') {
    return Buffer.from(data.content, 'base64').toString('utf-8');
  }

  throw new Error(`Could not fetch ${owner}/${repo}/${path}`);
}

// ── Resolve HEAD ──

export async function resolveHead(owner: string, repo: string): Promise<string> {
  const { data } = await octokit().rest.repos.get({ owner, repo });
  const branch = data.default_branch;

  const { data: ref } = await octokit().rest.git.getRef({
    owner,
    repo,
    ref: `heads/${branch}`,
  });

  return ref.object.sha;
}

// ── License ──

export async function fetchRepoLicense(
  owner: string,
  repo: string,
): Promise<License | null> {
  try {
    const { data } = await octokit().rest.licenses.getForRepo({ owner, repo });
    if (data.license?.spdx_id) {
      return classify(data.license.spdx_id);
    }
  } catch {
    // No license detected
  }
  return null;
}
