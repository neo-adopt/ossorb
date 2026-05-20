import type {
  BudgetConfig,
  FileTreeEntry,
  SlicePhaseResult,
  FileSlice,
} from '../core/types.js';
import { fetchFileTree, fetchBlob, resolveHead } from '../core/github.js';
import { readCache, writeCache } from '../core/cache.js';
import { estimateTokens, shouldFetchFile } from '../core/budget.js';
import { spinner, bold, dim, cyan, yellow } from '../utils/ui.js';

const SOURCE_EXTENSIONS = new Set([
  'ts', 'tsx', 'js', 'jsx', 'mts', 'mjs', 'cts', 'cjs',
  'py', 'go', 'rs', 'rb', 'java', 'kt', 'swift', 'c', 'cpp', 'h',
]);

const SKIP_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage',
  '__pycache__', '.next', '.nuxt', '.turbo', 'vendor',
]);

export async function runSlice(
  repo: string,
  budget: BudgetConfig,
  opts: { commit?: string; symbols?: string[] } = {},
): Promise<SlicePhaseResult> {
  const [owner, name] = repo.split('/');
  if (!owner || !name) throw new Error(`Invalid repo: ${repo}`);

  const s = spinner(`Resolving HEAD for ${cyan(repo)}...`);
  const commit = opts.commit ?? await resolveHead(owner, name);
  s.stop(`Resolved ${commit.slice(0, 7)}`);

  const treeCacheKey = `repos/${owner}/${name}/tree-${commit}.json`;
  let tree = await readCache<FileTreeEntry[]>(treeCacheKey);

  if (!tree) {
    const ts = spinner('Fetching file tree...');
    tree = await fetchFileTree(owner, name, commit);
    await writeCache(treeCacheKey, tree);
    ts.stop(`File tree: ${tree.length} entries`);
  } else {
    console.log(`  ${dim('Using cached file tree')}`);
  }

  const relevantFiles = filterRelevantFiles(tree);

  console.log(`  ${bold('Source files:')} ${relevantFiles.length} of ${tree.length} total`);
  console.log(`  ${bold('Budget:')} ${budget.mode} (${budget.fetchStrategy})`);
  console.log('');

  const slices = await fetchAndSlice(owner, name, relevantFiles, commit, budget);

  const totalTokens = slices.reduce((sum, s) => sum + estimateTokens(s.content), 0);
  console.log(`  ${bold('Sliced:')} ${slices.length} files, ~${totalTokens} tokens`);
  console.log('');

  const result: SlicePhaseResult = {
    repo,
    commit,
    fileTree: tree,
    slices,
    budget,
    timestamp: new Date().toISOString(),
  };

  await writeCache(`sessions/latest-slice.json`, result);

  return result;
}

function filterRelevantFiles(tree: FileTreeEntry[]): FileTreeEntry[] {
  return tree.filter((entry) => {
    if (entry.type !== 'file') return false;

    const parts = entry.path.split('/');
    if (parts.some((p) => SKIP_DIRS.has(p))) return false;

    const ext = entry.path.split('.').pop() ?? '';
    if (!SOURCE_EXTENSIONS.has(ext)) return false;

    const lowerPath = entry.path.toLowerCase();
    if (lowerPath.includes('.test.') || lowerPath.includes('.spec.')) return false;
    if (lowerPath.includes('__tests__') || lowerPath.includes('__mocks__')) return false;

    return true;
  });
}

async function fetchAndSlice(
  owner: string,
  repo: string,
  files: FileTreeEntry[],
  commit: string,
  budget: BudgetConfig,
): Promise<FileSlice[]> {
  // Lazy import to avoid circular deps at module load time
  const { extractSlices } = await import('../ast/slice-extract.js');
  const { extractImports } = await import('../ast/deps.js');
  const { extractSymbols } = await import('../ast/symbols.js');

  const slices: FileSlice[] = [];
  let totalTokens = 0;

  const s = spinner(`Fetching and slicing (${budget.mode} budget)...`);

  for (const file of files) {
    if (!shouldFetchFile(totalTokens, budget)) {
      break;
    }

    try {
      const content = await fetchBlob(owner, repo, file.path);
      const ext = file.path.split('.').pop() ?? '';
      const slice = extractSlices(content, file.path, ext, budget);
      totalTokens += estimateTokens(slice.content);
      slices.push(slice);
    } catch {
      // Skip files that can't be fetched
    }
  }

  s.stop(`Sliced ${slices.length} files`);
  return slices;
}

export function presentSlices(result: SlicePhaseResult): void {
  for (const slice of result.slices) {
    const symbolCount = slice.symbols.length;
    const tokenEst = estimateTokens(slice.content);

    console.log(`  ${bold(slice.path)} ${dim(`(${symbolCount} symbols, ~${tokenEst} tokens)`)}`);

    if (result.budget.fetchStrategy === 'signatures') {
      for (const sym of slice.symbols) {
        const exported = sym.exported ? 'export ' : '';
        console.log(`    ${dim(exported)}${sym.kind} ${cyan(sym.name)}`);
        if (sym.signature) {
          console.log(`      ${dim(sym.signature)}`);
        }
      }
    } else {
      for (const sym of slice.symbols) {
        console.log(`    ${sym.exported ? 'export ' : ''}${sym.kind} ${cyan(sym.name)} ${dim(`(L${sym.startLine}-${sym.endLine})`)}`);
      }
    }

    console.log('');
  }
}
