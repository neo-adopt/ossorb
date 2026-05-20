import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Config files checked in priority order. */
const FORMATTER_CONFIGS: Array<{ file: string; name: string }> = [
  { file: '.prettierrc', name: 'prettier' },
  { file: '.prettierrc.json', name: 'prettier' },
  { file: 'biome.json', name: 'biome' },
  { file: 'dprint.json', name: 'dprint' },
];

/**
 * Detect which formatter is configured in the project.
 * Returns 'prettier' | 'biome' | 'dprint' | null.
 */
export function detectFormatter(projectRoot: string): string | null {
  for (const cfg of FORMATTER_CONFIGS) {
    if (existsSync(join(projectRoot, cfg.file))) {
      return cfg.name;
    }
  }
  return null;
}

/**
 * Run the project's code formatter on the given files.
 *
 * Detection order:
 *  1. .prettierrc / .prettierrc.json  -> npx prettier --write
 *  2. biome.json                      -> npx @biomejs/biome format --write
 *  3. dprint.json                     -> npx dprint fmt
 *  4. fallback                        -> npx prettier --write
 *
 * Returns true if the formatter succeeded, false otherwise.
 */
export async function formatFiles(paths: string[]): Promise<boolean> {
  if (paths.length === 0) return true;

  // Find project root by walking up from the first file's directory
  const projectRoot = findProjectRoot(paths[0]);
  const formatter = detectFormatter(projectRoot);
  const quotedPaths = paths.map((p) => `"${p}"`).join(' ');

  try {
    switch (formatter) {
      case 'prettier':
        execSync(`npx prettier --write ${quotedPaths}`, {
          cwd: projectRoot,
          stdio: 'pipe',
        });
        return true;

      case 'biome':
        execSync(`npx @biomejs/biome format --write ${quotedPaths}`, {
          cwd: projectRoot,
          stdio: 'pipe',
        });
        return true;

      case 'dprint':
        execSync(`npx dprint fmt ${quotedPaths}`, {
          cwd: projectRoot,
          stdio: 'pipe',
        });
        return true;

      default:
        // No config found: fall back to prettier
        execSync(`npx prettier --write ${quotedPaths}`, {
          cwd: projectRoot,
          stdio: 'pipe',
        });
        return true;
    }
  } catch {
    return false;
  }
}

// ── Helpers ──

/**
 * Walk up from a path to find the nearest directory containing package.json,
 * falling back to cwd.
 */
function findProjectRoot(fromPath: string): string {
  let dir = fromPath;
  for (let i = 0; i < 50; i++) {
    if (existsSync(join(dir, 'package.json'))) return dir;
    const parent = join(dir, '..');
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}
