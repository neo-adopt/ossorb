import type {
  RepoSummary,
  AdaptationPlan,
  FileMove,
  RenameRule,
} from '../core/types.js';
import { writeCache, readCache } from '../core/cache.js';
import { fileTree, readJson } from '../utils/fs.js';
import { confirm } from '../utils/prompt.js';
import { spinner, bold, dim, cyan, green, yellow, red } from '../utils/ui.js';

const ANTHROPIC_API = 'https://api.anthropic.com/v1/messages';

export async function runPlan(
  summary: RepoSummary,
  targetDir: string,
): Promise<AdaptationPlan> {
  const s = spinner('Gathering project context...');

  const userContext = await gatherUserContext(targetDir);

  s.stop('Project context loaded');

  const plan = await generatePlan(summary, userContext, targetDir);

  presentPlan(plan);

  const approved = await confirm('Approve this plan?');
  plan.approved = approved;

  if (approved) {
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    await writeCache(
      `plans/${summary.repo.replace('/', '-')}-${ts}.json`,
      plan,
    );
  }

  return plan;
}

interface UserContext {
  projectTree: string[];
  packageJson: Record<string, any> | null;
  tsConfig: Record<string, any> | null;
}

async function gatherUserContext(targetDir: string): Promise<UserContext> {
  const tree = await fileTree(targetDir, {
    extensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  });

  const packageJson = await readJson<Record<string, any>>(
    `${targetDir}/package.json`,
  );

  const tsConfig = await readJson<Record<string, any>>(
    `${targetDir}/tsconfig.json`,
  );

  return { projectTree: tree.slice(0, 100), packageJson, tsConfig };
}

async function generatePlan(
  summary: RepoSummary,
  context: UserContext,
  targetDir: string,
): Promise<AdaptationPlan> {
  const apiKey = process.env.ANTHROPIC_API_KEY;

  if (apiKey) {
    return generatePlanWithLLM(summary, context, targetDir, apiKey);
  }

  return generatePlanTemplate(summary, targetDir);
}

async function generatePlanWithLLM(
  summary: RepoSummary,
  context: UserContext,
  targetDir: string,
  apiKey: string,
): Promise<AdaptationPlan> {
  const s = spinner('Generating adaptation plan with LLM...');

  const systemPrompt = `You are a code adaptation planner. Given a source repository summary and target project context, produce a JSON adaptation plan. Be precise and minimal. Output ONLY valid JSON, no markdown.`;

  const userMessage = `
Source repo: ${summary.repo} @ ${summary.commit.slice(0, 7)}

Architecture:
${summary.architecture}

Entry points: ${summary.entryPoints.join(', ')}
External deps: ${summary.externalDeps.join(', ')}
Hook points:
${summary.hookPoints.join('\n')}

Target project files (first 50):
${context.projectTree.slice(0, 50).join('\n')}

Target dependencies: ${JSON.stringify(Object.keys(context.packageJson?.dependencies ?? {}))}

Target dir: ${targetDir}

Produce a JSON object with this exact schema:
{
  "fileMoves": [{"from": "source/path", "to": "target/path"}],
  "renames": [{"from": "OldName", "to": "NewName", "scope": "symbol|file|import"}],
  "importRewrites": [{"from": "old/import", "to": "new/import"}],
  "depsToAdd": ["package-name"],
  "depsToRemove": [],
  "formattingNotes": "brief note",
  "testExpectations": ["what to test"],
  "humanNotes": "explanation of the plan"
}`;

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
        max_tokens: 2048,
        messages: [
          { role: 'user', content: userMessage },
        ],
        system: systemPrompt,
      }),
    });

    const data = (await response.json()) as any;
    const text = data.content?.[0]?.text ?? '';

    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      s.stop('Plan generated');

      return {
        repo: summary.repo,
        commit: summary.commit,
        fileMoves: parsed.fileMoves ?? [],
        renames: parsed.renames ?? [],
        importRewrites: parsed.importRewrites ?? [],
        depsToAdd: parsed.depsToAdd ?? [],
        depsToRemove: parsed.depsToRemove ?? [],
        formattingNotes: parsed.formattingNotes ?? '',
        testExpectations: parsed.testExpectations ?? [],
        humanNotes: parsed.humanNotes ?? '',
        approved: false,
      };
    }
  } catch (err: any) {
    s.stop(yellow('LLM call failed, using template'));
  }

  return generatePlanTemplate(summary, targetDir);
}

function generatePlanTemplate(
  summary: RepoSummary,
  targetDir: string,
): AdaptationPlan {
  const fileMoves: FileMove[] = summary.entryPoints.map((ep) => ({
    from: ep,
    to: `${targetDir}/${ep.split('/').pop()}`,
  }));

  return {
    repo: summary.repo,
    commit: summary.commit,
    fileMoves,
    renames: [],
    importRewrites: [],
    depsToAdd: summary.externalDeps,
    depsToRemove: [],
    formattingNotes: 'Run project formatter after absorption',
    testExpectations: ['Compile check passes', 'Existing tests still pass'],
    humanNotes: `Template plan — review and adjust file moves and renames before approving.`,
    approved: false,
  };
}

export function presentPlan(plan: AdaptationPlan): void {
  console.log('');
  console.log(`  ${bold('Adaptation Plan')} for ${cyan(plan.repo)}`);
  console.log('');

  if (plan.fileMoves.length > 0) {
    console.log(`  ${bold('File moves:')}`);
    for (const m of plan.fileMoves) {
      console.log(`    ${m.from} ${dim('→')} ${green(m.to)}`);
    }
    console.log('');
  }

  if (plan.renames.length > 0) {
    console.log(`  ${bold('Renames:')}`);
    for (const r of plan.renames) {
      console.log(`    ${r.from} ${dim('→')} ${green(r.to)} ${dim(`(${r.scope})`)}`);
    }
    console.log('');
  }

  if (plan.importRewrites.length > 0) {
    console.log(`  ${bold('Import rewrites:')}`);
    for (const r of plan.importRewrites) {
      console.log(`    ${dim(r.from)} ${dim('→')} ${r.to}`);
    }
    console.log('');
  }

  if (plan.depsToAdd.length > 0) {
    console.log(`  ${bold('Dependencies to add:')} ${plan.depsToAdd.join(', ')}`);
    console.log('');
  }

  if (plan.testExpectations.length > 0) {
    console.log(`  ${bold('Test expectations:')}`);
    for (const t of plan.testExpectations) {
      console.log(`    - ${t}`);
    }
    console.log('');
  }

  if (plan.humanNotes) {
    console.log(`  ${bold('Notes:')} ${plan.humanNotes}`);
    console.log('');
  }
}
