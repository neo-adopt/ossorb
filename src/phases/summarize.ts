import type {
  SlicePhaseResult,
  RepoSummary,
  DepGraphNode,
  FileSlice,
} from '../core/types.js';
import { readCache, writeCache } from '../core/cache.js';
import { spinner, bold, dim, cyan } from '../utils/ui.js';

export async function runSummarize(
  sliceResult: SlicePhaseResult,
): Promise<RepoSummary> {
  const cacheKey = `summaries/${sliceResult.repo.replace('/', '/')}/${sliceResult.commit}.json`;
  const cached = await readCache<RepoSummary>(cacheKey);

  if (cached) {
    console.log(`  ${dim('Using cached summary for')} ${cyan(sliceResult.repo)}@${dim(sliceResult.commit.slice(0, 7))}`);
    return cached;
  }

  const s = spinner(`Building dependency graph for ${sliceResult.repo}...`);

  const depGraph = buildDepGraph(sliceResult.slices);
  const entryPoints = identifyEntryPoints(depGraph);
  const externalDeps = collectExternalDeps(sliceResult.slices);

  s.stop('Dependency graph built');

  const architecture = buildArchitectureSummary(depGraph, entryPoints, externalDeps);

  const summary: RepoSummary = {
    repo: sliceResult.repo,
    commit: sliceResult.commit,
    description: '',
    architecture,
    entryPoints,
    depGraph,
    externalDeps,
    hookPoints: detectHookPoints(depGraph),
    cachedAt: new Date().toISOString(),
  };

  await writeCache(cacheKey, summary);

  return summary;
}

export function buildDepGraph(slices: FileSlice[]): DepGraphNode[] {
  const nodes = new Map<string, DepGraphNode>();

  for (const slice of slices) {
    nodes.set(slice.path, {
      path: slice.path,
      imports: slice.imports.filter((i) => !i.isExternal).map((i) => resolveImportPath(slice.path, i.specifier)),
      importedBy: [],
      externalDeps: slice.imports.filter((i) => i.isExternal).map((i) => i.specifier),
      symbols: slice.symbols.map((s) => s.name),
    });
  }

  for (const node of nodes.values()) {
    for (const imp of node.imports) {
      const target = findNode(nodes, imp);
      if (target) {
        target.importedBy.push(node.path);
      }
    }
  }

  return [...nodes.values()];
}

export function identifyEntryPoints(depGraph: DepGraphNode[]): string[] {
  return depGraph
    .filter((node) => node.importedBy.length === 0 && node.imports.length > 0)
    .sort((a, b) => b.imports.length - a.imports.length)
    .map((n) => n.path);
}

function collectExternalDeps(slices: FileSlice[]): string[] {
  const deps = new Set<string>();
  for (const slice of slices) {
    for (const imp of slice.imports) {
      if (imp.isExternal) {
        const parts = imp.specifier.split('/');
        deps.add(imp.specifier.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0]);
      }
    }
  }
  return [...deps].sort();
}

export function detectHookPoints(depGraph: DepGraphNode[]): string[] {
  const hooks: string[] = [];

  const entryNodes = depGraph.filter((n) => n.importedBy.length === 0);
  for (const node of entryNodes) {
    hooks.push(`Entry: ${node.path} (exports: ${node.symbols.join(', ')})`);
  }

  const leafNodes = depGraph.filter((n) => n.imports.length === 0 && n.symbols.length > 0);
  for (const node of leafNodes) {
    hooks.push(`Leaf: ${node.path} (self-contained: ${node.symbols.join(', ')})`);
  }

  return hooks;
}

function buildArchitectureSummary(
  depGraph: DepGraphNode[],
  entryPoints: string[],
  externalDeps: string[],
): string {
  const lines: string[] = [];

  lines.push(`${depGraph.length} modules, ${entryPoints.length} entry points`);

  if (externalDeps.length > 0) {
    lines.push(`External deps: ${externalDeps.join(', ')}`);
  }

  const layers = new Map<number, string[]>();
  const depths = computeDepths(depGraph);
  for (const [path, depth] of depths) {
    if (!layers.has(depth)) layers.set(depth, []);
    layers.get(depth)!.push(path);
  }

  for (const [depth, paths] of [...layers].sort((a, b) => a[0] - b[0])) {
    lines.push(`Layer ${depth}: ${paths.join(', ')}`);
  }

  return lines.join('\n');
}

function computeDepths(depGraph: DepGraphNode[]): Map<string, number> {
  const depths = new Map<string, number>();
  const nodeMap = new Map(depGraph.map((n) => [n.path, n]));

  function depth(path: string, visited: Set<string>): number {
    if (depths.has(path)) return depths.get(path)!;
    if (visited.has(path)) return 0;
    visited.add(path);

    const node = nodeMap.get(path);
    if (!node || node.imports.length === 0) {
      depths.set(path, 0);
      return 0;
    }

    const maxChildDepth = Math.max(
      ...node.imports.map((imp) => {
        const resolved = findNodePath(nodeMap, imp);
        return resolved ? depth(resolved, visited) : -1;
      }),
    );

    const d = maxChildDepth + 1;
    depths.set(path, d);
    return d;
  }

  for (const node of depGraph) {
    depth(node.path, new Set());
  }

  return depths;
}

function resolveImportPath(fromFile: string, specifier: string): string {
  if (!specifier.startsWith('.')) return specifier;

  const fromDir = fromFile.includes('/') ? fromFile.slice(0, fromFile.lastIndexOf('/')) : '';
  const parts = specifier.split('/');
  const dirParts = fromDir.split('/').filter(Boolean);

  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') dirParts.pop();
    else dirParts.push(part);
  }

  let resolved = dirParts.join('/');
  if (!resolved.match(/\.\w+$/)) resolved += '.ts';
  return resolved;
}

function findNode(nodes: Map<string, DepGraphNode>, importPath: string): DepGraphNode | undefined {
  if (nodes.has(importPath)) return nodes.get(importPath);

  for (const ext of ['.ts', '.tsx', '.js', '.jsx', '/index.ts', '/index.js']) {
    const candidate = importPath.replace(/\.\w+$/, '') + ext;
    if (nodes.has(candidate)) return nodes.get(candidate);
  }

  const stripped = importPath.replace(/\.\w+$/, '');
  if (nodes.has(stripped)) return nodes.get(stripped);

  return undefined;
}

function findNodePath(nodes: Map<string, DepGraphNode>, importPath: string): string | undefined {
  return findNode(nodes, importPath)?.path;
}

export function presentSummary(summary: RepoSummary): void {
  console.log('');
  console.log(`  ${bold('Repository:')} ${cyan(summary.repo)}@${dim(summary.commit.slice(0, 7))}`);
  console.log('');

  if (summary.entryPoints.length > 0) {
    console.log(`  ${bold('Entry points:')}`);
    for (const ep of summary.entryPoints) {
      console.log(`    ${ep}`);
    }
    console.log('');
  }

  if (summary.externalDeps.length > 0) {
    console.log(`  ${bold('External dependencies:')}`);
    console.log(`    ${summary.externalDeps.join(', ')}`);
    console.log('');
  }

  if (summary.hookPoints.length > 0) {
    console.log(`  ${bold('Integration points:')}`);
    for (const hp of summary.hookPoints) {
      console.log(`    ${hp}`);
    }
    console.log('');
  }

  console.log(`  ${bold('Architecture:')}`);
  for (const line of summary.architecture.split('\n')) {
    console.log(`    ${line}`);
  }
  console.log('');
}
