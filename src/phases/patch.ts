import type {
  AdaptationPlan,
  SlicePhaseResult,
  PatchResult,
  ProvenanceEntry,
} from '../core/types.js';
import { createEntry, writeManifest } from '../core/provenance.js';
import * as git from '../utils/git.js';
import { safeWrite } from '../utils/fs.js';
import { copySlicesToTarget } from '../transforms/move-files.js';
import { renameImports } from '../transforms/rename-imports.js';
import { renameSymbols } from '../transforms/rename-symbols.js';
import { mergeDependencies } from '../transforms/package-json.js';
import { formatFiles } from '../transforms/format.js';
import { spinner, bold, dim, cyan, green, yellow, red } from '../utils/ui.js';
import { readFile, writeFile } from 'node:fs/promises';
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const ANTHROPIC_API = 'https://api.anthropic.com/v1/messages';
const MAX_FIX_ITERATIONS = 3;

export async function runPatch(
  plan: AdaptationPlan,
  sliceResult: SlicePhaseResult,
  opts: { noTest?: boolean; noCompile?: boolean } = {},
): Promise<PatchResult> {
  if (!git.isGitRepo()) {
    throw new Error('Not a git repository. Run `git init` first.');
  }

  if (git.hasUncommittedChanges()) {
    console.log(`  ${yellow('Warning: uncommitted changes detected. Commit or stash first.')}`);
  }

  const baseBranch = git.currentBranch();
  const date = new Date().toISOString().slice(0, 10);
  const repoSlug = plan.repo.replace('/', '-');
  const branchName = `ossorb/${repoSlug}-${date}`;

  const s = spinner(`Creating branch ${cyan(branchName)}...`);
  git.createBranch(branchName);
  s.stop(`On branch ${branchName}`);

  const writtenFiles = await applyTransforms(plan, sliceResult);

  const provenance = buildProvenance(plan, sliceResult);
  await writeManifest(provenance);
  writtenFiles.push('.ossorb-manifest.yaml');

  git.stageAll();
  git.commit(`ossorb: absorb from ${plan.repo}`);

  let compilePassed: boolean | null = null;
  let testsPassed: boolean | null = null;
  const errors: string[] = [];

  if (!opts.noCompile) {
    compilePassed = await runCompileLoop(errors);
  }

  if (!opts.noTest && compilePassed !== false) {
    testsPassed = await runTestLoop(errors);
  }

  const diffStats = git.diffStat(baseBranch);

  console.log('');
  console.log(`  ${bold('Patch complete')}`);
  console.log(`  ${bold('Branch:')} ${cyan(branchName)}`);
  console.log(`  ${bold('Files:')} ${diffStats.filesChanged} changed, ${green(`+${diffStats.additions}`)} ${red(`-${diffStats.deletions}`)}`);

  if (compilePassed !== null) {
    console.log(`  ${bold('Compile:')} ${compilePassed ? green('passed') : red('failed')}`);
  }
  if (testsPassed !== null) {
    console.log(`  ${bold('Tests:')} ${testsPassed ? green('passed') : red('failed')}`);
  }

  if (errors.length > 0) {
    console.log('');
    console.log(`  ${yellow(`${errors.length} errors encountered:`)}`);
    for (const e of errors.slice(0, 5)) {
      console.log(`    ${dim(e.slice(0, 120))}`);
    }
  }

  console.log('');
  console.log(`  ${dim(`Review: git diff ${baseBranch}...${branchName}`)}`);
  console.log(`  ${dim(`Merge:  git checkout ${baseBranch} && git merge ${branchName}`)}`);
  console.log(`  ${dim(`Discard: git checkout ${baseBranch} && git branch -D ${branchName}`)}`);
  console.log('');

  return {
    branchName,
    filesWritten: writtenFiles,
    diffStat: diffStats,
    testsPassed,
    compilePassed,
    errors,
    provenance,
  };
}

async function applyTransforms(
  plan: AdaptationPlan,
  sliceResult: SlicePhaseResult,
): Promise<string[]> {
  const s = spinner('Applying deterministic transforms...');
  const writtenFiles: string[] = [];

  // 1. Copy slices to target locations
  const slicesToCopy = plan.fileMoves.map((m) => {
    const slice = sliceResult.slices.find((s) => s.path === m.from);
    return {
      sourcePath: m.from,
      content: slice?.content ?? '',
    };
  });

  const targetDir = plan.fileMoves[0]?.to
    ? plan.fileMoves[0].to.slice(0, plan.fileMoves[0].to.lastIndexOf('/')) || '.'
    : '.';

  const copied = await copySlicesToTarget(slicesToCopy, targetDir);
  writtenFiles.push(...copied);

  // 2. Apply import rewrites
  if (plan.importRewrites.length > 0) {
    for (const filePath of writtenFiles) {
      try {
        const content = await readFile(filePath, 'utf-8');
        const updated = renameImports(content, plan.importRewrites);
        if (updated !== content) {
          await writeFile(filePath, updated, 'utf-8');
        }
      } catch {
        // File might not exist or be unreadable
      }
    }
  }

  // 3. Apply symbol renames
  const symbolRenames = plan.renames.filter((r) => r.scope === 'symbol');
  if (symbolRenames.length > 0) {
    for (const filePath of writtenFiles) {
      try {
        const content = await readFile(filePath, 'utf-8');
        const updated = renameSymbols(content, symbolRenames);
        if (updated !== content) {
          await writeFile(filePath, updated, 'utf-8');
        }
      } catch {
        // Skip
      }
    }
  }

  // 4. Update package.json
  if (plan.depsToAdd.length > 0 || plan.depsToRemove.length > 0) {
    try {
      await mergeDependencies(
        join(process.cwd(), 'package.json'),
        plan.depsToAdd,
        plan.depsToRemove,
      );
    } catch {
      // No package.json or invalid
    }
  }

  // 5. Format
  if (writtenFiles.length > 0) {
    await formatFiles(writtenFiles);
  }

  s.stop(`Applied transforms to ${writtenFiles.length} files`);
  return writtenFiles;
}

async function runCompileLoop(errors: string[]): Promise<boolean> {
  const s = spinner('Running compile check...');

  for (let attempt = 0; attempt <= MAX_FIX_ITERATIONS; attempt++) {
    const result = tryCompile();

    if (result.success) {
      s.stop('Compile passed');
      return true;
    }

    errors.push(...result.errors);

    if (attempt < MAX_FIX_ITERATIONS) {
      const fixed = await diagnoseAndFix(result.errors, 'compile');
      if (!fixed) break;
      s.stop(`Fix attempt ${attempt + 1}...`);
    }
  }

  s.stop(red('Compile failed'));
  return false;
}

async function runTestLoop(errors: string[]): Promise<boolean> {
  const s = spinner('Running tests...');

  for (let attempt = 0; attempt <= MAX_FIX_ITERATIONS; attempt++) {
    const result = tryTest();

    if (result.success) {
      s.stop('Tests passed');
      return true;
    }

    errors.push(...result.errors);

    if (attempt < MAX_FIX_ITERATIONS) {
      const fixed = await diagnoseAndFix(result.errors, 'test');
      if (!fixed) break;
    }
  }

  s.stop(yellow('Tests failed (non-blocking)'));
  return false;
}

function tryCompile(): { success: boolean; errors: string[] } {
  try {
    execSync('npx tsc --noEmit 2>&1', { encoding: 'utf-8', cwd: process.cwd() });
    return { success: true, errors: [] };
  } catch (err: any) {
    const output = err.stdout ?? err.message ?? '';
    return {
      success: false,
      errors: output.split('\n').filter((l: string) => l.includes('error TS')),
    };
  }
}

function tryTest(): { success: boolean; errors: string[] } {
  try {
    execSync('npm test 2>&1', {
      encoding: 'utf-8',
      cwd: process.cwd(),
      timeout: 60_000,
    });
    return { success: true, errors: [] };
  } catch (err: any) {
    const output = err.stdout ?? err.message ?? '';
    return {
      success: false,
      errors: output.split('\n').slice(-20),
    };
  }
}

async function diagnoseAndFix(
  errors: string[],
  phase: 'compile' | 'test',
): Promise<boolean> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return false;

  try {
    const response = await fetch(ANTHROPIC_API, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 1024,
        system: `You are diagnosing ${phase} errors in absorbed OSS code. Suggest a minimal fix. Output ONLY the file path and a unified diff snippet. No explanation.`,
        messages: [
          {
            role: 'user',
            content: `Errors:\n${errors.slice(0, 10).join('\n')}\n\nSuggest a fix:`,
          },
        ],
      }),
    });

    const data = (await response.json()) as any;
    const suggestion = data.content?.[0]?.text ?? '';

    if (suggestion.includes('---') || suggestion.includes('@@')) {
      console.log(`  ${dim('LLM suggested a fix (review in diff)')}`);
      // For now, log the suggestion. Full auto-apply is a future enhancement.
    }

    return false;
  } catch {
    return false;
  }
}

function buildProvenance(
  plan: AdaptationPlan,
  sliceResult: SlicePhaseResult,
): ProvenanceEntry[] {
  return sliceResult.slices.map((slice) =>
    createEntry(plan.repo, plan.commit, slice.path, ''),
  );
}
