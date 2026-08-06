import { program } from 'commander';
import type { LicensePolicy, BudgetMode } from './core/types.js';
import { getBudget } from './core/budget.js';
import { ensureCacheDir } from './core/cache.js';
import { readManifest } from './core/provenance.js';
import { isAllowed } from './core/license.js';
import { banner, spinner, bold, dim, green, yellow, red, cyan } from './utils/ui.js';

program
  .name('ossorb')
  .description("The Don't Code Harness — check open source before generating from scratch")
  .version('0.1.0')
  .hook('preAction', async () => {
    await ensureCacheDir();
  });

// ── Phase 1: SEARCH ──

program
  .command('search')
  .description('Search for OSS implementations (Phase 1)')
  .argument('<query>', 'what to search for')
  .option('-l, --language <lang>', 'filter by language')
  .option('--license <policy>', 'license policy: permissive, copyleft, any', 'permissive')
  .option('-n, --max-results <n>', 'max results', '5')
  .action(async (query: string, opts: Record<string, string>) => {
    banner();
    const { runSearch } = await import('./phases/search.js');

    const result = await runSearch({
      query,
      language: opts.language,
      licensePolicy: (opts.license ?? 'permissive') as LicensePolicy,
      maxResults: parseInt(opts.maxResults ?? '5', 10),
    });

    if (result.selectedRepos.length > 0) {
      console.log(dim('  Next: ossorb slice <owner/repo> --budget normal'));
    }
  });

// ── Phase 2: SLICE ──

program
  .command('slice')
  .description('AST-extract symbols from a repo (Phase 2)')
  .argument('<repo>', 'repository (owner/name)')
  .option('--budget <mode>', 'token budget: tiny, normal, deep', 'normal')
  .option('--symbols <names>', 'comma-separated symbol names to focus on')
  .option('--commit <sha>', 'pin to specific commit')
  .action(async (repo: string, opts: Record<string, string>) => {
    banner();
    const { runSlice, presentSlices } = await import('./phases/slice.js');
    const budget = getBudget((opts.budget ?? 'normal') as BudgetMode);
    const symbols = opts.symbols ? opts.symbols.split(',').map((s) => s.trim()) : undefined;

    const result = await runSlice(repo, budget, { commit: opts.commit, symbols });

    presentSlices(result);

    console.log(dim('  Next: ossorb summarize ' + repo));
  });

// ── Phase 3: SUMMARIZE ──

program
  .command('summarize')
  .description('Build dependency graph and summary (Phase 3)')
  .argument('<repo>', 'repository (owner/name)')
  .option('--commit <sha>', 'pin to specific commit')
  .option('--refresh', 'force re-summarize, ignore cache')
  .action(async (repo: string, opts: Record<string, string>) => {
    banner();
    const { runSlice } = await import('./phases/slice.js');
    const { runSummarize, presentSummary } = await import('./phases/summarize.js');
    const { readCache, invalidate } = await import('./core/cache.js');
    const { getBudget } = await import('./core/budget.js');

    if (opts.refresh) {
      const [owner, name] = repo.split('/');
      await invalidate(`summaries/${owner}/${name}`);
    }

    // Check if we have a cached slice result
    let sliceResult = await readCache<any>(`sessions/latest-slice.json`);

    if (!sliceResult || sliceResult.repo !== repo) {
      console.log(dim('  No cached slices — running slice phase first (normal budget)'));
      sliceResult = await runSlice(repo, getBudget('normal'), { commit: opts.commit });
    }

    const summary = await runSummarize(sliceResult);

    presentSummary(summary);

    console.log(dim('  Next: ossorb plan ' + repo + ' --target <dir>'));
  });

// ── Phase 4: PLAN ──

program
  .command('plan')
  .description('Generate adaptation plan (Phase 4)')
  .argument('<repo>', 'repository (owner/name)')
  .option('--target <dir>', 'target directory in your project', '.')
  .option('--commit <sha>', 'pin to specific commit')
  .action(async (repo: string, opts: Record<string, string>) => {
    banner();
    const { runSlice } = await import('./phases/slice.js');
    const { runSummarize } = await import('./phases/summarize.js');
    const { runPlan } = await import('./phases/plan.js');
    const { readCache } = await import('./core/cache.js');
    const { getBudget } = await import('./core/budget.js');

    let sliceResult = await readCache<any>(`sessions/latest-slice.json`);
    if (!sliceResult || sliceResult.repo !== repo) {
      sliceResult = await runSlice(repo, getBudget('normal'), { commit: opts.commit });
    }

    const summary = await runSummarize(sliceResult);
    const plan = await runPlan(summary, opts.target ?? '.');

    if (plan.approved) {
      console.log(green('  Plan approved.'));
      console.log(dim(`  Next: ossorb patch ${repo} --target ${opts.target ?? '.'}`));
    } else {
      console.log(yellow('  Plan not approved. Adjust and re-run.'));
    }
    console.log('');
  });

// ── Phase 5: PATCH ──

program
  .command('patch')
  .description('Apply absorption to a git branch (Phase 5)')
  .argument('<repo>', 'repository (owner/name)')
  .option('--target <dir>', 'target directory', '.')
  .option('--commit <sha>', 'pin to specific commit')
  .option('--no-test', 'skip test check')
  .option('--no-compile', 'skip compile check')
  .action(async (repo: string, opts: Record<string, string | boolean>) => {
    banner();
    const { runSlice } = await import('./phases/slice.js');
    const { runSummarize } = await import('./phases/summarize.js');
    const { runPlan } = await import('./phases/plan.js');
    const { runPatch } = await import('./phases/patch.js');
    const { readCache } = await import('./core/cache.js');
    const { getBudget } = await import('./core/budget.js');

    let sliceResult = await readCache<any>(`sessions/latest-slice.json`);
    if (!sliceResult || sliceResult.repo !== repo) {
      sliceResult = await runSlice(repo, getBudget('normal'), { commit: opts.commit as string });
    }

    const summary = await runSummarize(sliceResult);
    const plan = await runPlan(summary, (opts.target ?? '.') as string);

    if (!plan.approved) {
      console.log(yellow('  Plan not approved. Aborting patch.'));
      return;
    }

    await runPatch(plan, sliceResult, {
      noTest: opts.test === false,
      noCompile: opts.compile === false,
    });
  });

// ── Chain: RUN ──

program
  .command('run')
  .description('Run all 5 phases interactively')
  .argument('<query>', 'what to search for')
  .option('--budget <mode>', 'token budget: tiny, normal, deep', 'normal')
  .option('--target <dir>', 'target directory', '.')
  .option('--license <policy>', 'license policy', 'permissive')
  .option('-l, --language <lang>', 'filter by language')
  .option('--no-test', 'skip test check')
  .option('--no-compile', 'skip compile check')
  .action(async (query: string, opts: Record<string, string | boolean>) => {
    banner();
    const { runSearch } = await import('./phases/search.js');
    const { runSlice } = await import('./phases/slice.js');
    const { runSummarize, presentSummary } = await import('./phases/summarize.js');
    const { runPlan } = await import('./phases/plan.js');
    const { runPatch } = await import('./phases/patch.js');

    const budget = getBudget((opts.budget ?? 'normal') as BudgetMode);

    // Phase 1: Search
    console.log(bold('  ── Phase 1: Search ──\n'));
    const searchResult = await runSearch({
      query,
      language: opts.language as string,
      licensePolicy: (opts.license ?? 'permissive') as LicensePolicy,
      maxResults: 5,
    });

    if (searchResult.selectedRepos.length === 0) {
      console.log(yellow('  No repos selected. Aborting.'));
      return;
    }

    const repo = searchResult.selectedRepos[0];

    // Phase 2: Slice
    console.log(bold('  ── Phase 2: Slice ──\n'));
    const sliceResult = await runSlice(repo, budget);

    // Phase 3: Summarize
    console.log(bold('  ── Phase 3: Summarize ──\n'));
    const summary = await runSummarize(sliceResult);
    presentSummary(summary);

    // Phase 4: Plan
    console.log(bold('  ── Phase 4: Plan ──\n'));
    const plan = await runPlan(summary, (opts.target ?? '.') as string);

    if (!plan.approved) {
      console.log(yellow('  Plan not approved. Stopping before patch.'));
      return;
    }

    // Phase 5: Patch
    console.log(bold('  ── Phase 5: Patch ──\n'));
    await runPatch(plan, sliceResult, {
      noTest: opts.test === false,
      noCompile: opts.compile === false,
    });
  });

// ── Audit (unchanged) ──

program
  .command('audit')
  .description('Audit absorbed code provenance')
  .option('--manifest <path>', 'manifest path', '.ossorb-manifest.yaml')
  .action(async (opts: Record<string, string>) => {
    banner();

    const s = spinner('Reading provenance manifest...');
    const entries = await readManifest(opts.manifest);
    s.stop(`Found ${entries.length} provenance entries`);

    if (entries.length === 0) {
      console.log(`\n  ${dim('No absorbed code found. Manifest is clean.')}\n`);
      return;
    }

    console.log('');
    for (const e of entries) {
      const licenseOk = isAllowed(e.license, 'permissive');
      const icon = licenseOk ? green('✓') : yellow('⚠');
      console.log(`  ${icon} ${bold(e.sourceRepo)} ${dim(e.sourcePath)}`);
      console.log(`    License: ${licenseOk ? e.license : yellow(e.license)} | ${dim(e.extractedAt)}`);
    }

    const warnings = entries.filter((e) => !isAllowed(e.license, 'permissive'));
    if (warnings.length > 0) {
      console.log(`\n  ${yellow(`⚠ ${warnings.length} entries with non-permissive licenses`)}`);
    }
    console.log('');
  });

program.parse();
