import { execSync } from 'node:child_process';

function run(cmd: string): string {
  return execSync(cmd, { encoding: 'utf-8', cwd: process.cwd() }).trim();
}

function runSafe(cmd: string): string | null {
  try {
    return run(cmd);
  } catch {
    return null;
  }
}

export function isGitRepo(): boolean {
  return runSafe('git rev-parse --is-inside-work-tree') === 'true';
}

export function currentBranch(): string {
  return run('git rev-parse --abbrev-ref HEAD');
}

export function createBranch(name: string): void {
  run(`git checkout -b ${name}`);
}

export function switchBranch(name: string): void {
  run(`git checkout ${name}`);
}

export function stageFiles(paths: string[]): void {
  if (paths.length === 0) return;
  run(`git add ${paths.map((p) => `"${p}"`).join(' ')}`);
}

export function stageAll(): void {
  run('git add -A');
}

export function commit(message: string): void {
  run(`git commit -m "${message.replace(/"/g, '\\"')}"`);
}

export function diffAgainst(base: string): string {
  return run(`git diff ${base}...HEAD`);
}

export function diffStat(base: string): {
  additions: number;
  deletions: number;
  filesChanged: number;
} {
  const stat = runSafe(`git diff --stat ${base}...HEAD`);
  if (!stat) return { additions: 0, deletions: 0, filesChanged: 0 };

  const lines = stat.split('\n');
  const summary = lines[lines.length - 1] ?? '';

  const filesMatch = summary.match(/(\d+) files? changed/);
  const addMatch = summary.match(/(\d+) insertions?/);
  const delMatch = summary.match(/(\d+) deletions?/);

  return {
    filesChanged: filesMatch ? parseInt(filesMatch[1], 10) : 0,
    additions: addMatch ? parseInt(addMatch[1], 10) : 0,
    deletions: delMatch ? parseInt(delMatch[1], 10) : 0,
  };
}

export function hasUncommittedChanges(): boolean {
  const status = runSafe('git status --porcelain');
  return status !== null && status.length > 0;
}
