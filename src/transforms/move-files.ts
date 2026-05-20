import { readFile, unlink } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { FileMove } from '../core/types.js';
import { fileTree, safeRead, safeWrite } from '../utils/fs.js';
import { renameImports } from './rename-imports.js';

export interface MoveResult {
  moved: FileMove[];
  /** Files whose imports were updated to reflect the moves. */
  updatedRefs: string[];
}

/**
 * Move files and update cross-references across the project.
 *
 * For each FileMove:
 *  1. Read source content from `move.from`
 *  2. Write to `move.to` (creating dirs as needed)
 *  3. Delete the original at `move.from`
 *  4. Scan all .ts/.js/.tsx/.jsx files in projectRoot for imports referencing the old path
 *  5. Update those imports using renameImports
 */
export async function moveFiles(
  moves: FileMove[],
  projectRoot: string,
): Promise<MoveResult> {
  const moved: FileMove[] = [];
  const updatedRefsSet = new Set<string>();

  // Build import rewrite rules from the moves.
  // We compute specifier-level rules so renameImports can match them.
  const importRules: Array<{ from: string; to: string }> = [];

  for (const move of moves) {
    const fromAbs = resolve(projectRoot, move.from);
    const toAbs = resolve(projectRoot, move.to);

    // 1. Read source
    const content = await safeRead(fromAbs);
    if (content === null) continue;

    // 2. Write to destination
    await safeWrite(toAbs, content);

    // 3. Delete original
    await unlink(fromAbs);

    moved.push(move);

    // Build a specifier mapping: strip extensions for TS-style imports.
    const fromRel = move.from.replace(/\.(tsx?|jsx?)$/, '');
    const toRel = move.to.replace(/\.(tsx?|jsx?)$/, '');

    importRules.push({ from: fromRel, to: toRel });
  }

  // 4-5. Scan all source files and update imports
  const sourceExtensions = ['ts', 'tsx', 'js', 'jsx'];
  const allFiles = await fileTree(projectRoot, { extensions: sourceExtensions });

  for (const relFile of allFiles) {
    const absFile = join(projectRoot, relFile);
    const content = await safeRead(absFile);
    if (content === null) continue;

    // Build file-relative rules for this specific file
    const fileDir = dirname(relFile);
    const relativeRules: Array<{ from: string; to: string }> = [];

    for (const rule of importRules) {
      // Compute relative specifiers from this file's perspective
      const fromSpecifier = toRelativeSpecifier(fileDir, rule.from);
      const toSpecifier = toRelativeSpecifier(fileDir, rule.to);

      if (fromSpecifier !== toSpecifier) {
        relativeRules.push({ from: fromSpecifier, to: toSpecifier });
      }
    }

    if (relativeRules.length === 0) continue;

    const updated = renameImports(content, relativeRules);
    if (updated !== content) {
      await safeWrite(absFile, updated);
      updatedRefsSet.add(relFile);
    }
  }

  return {
    moved,
    updatedRefs: [...updatedRefsSet].sort(),
  };
}

/**
 * Write each slice's content to `targetDir/basename(sourcePath)`.
 * Returns the list of written file paths (absolute).
 */
export async function copySlicesToTarget(
  slices: Array<{ sourcePath: string; content: string }>,
  targetDir: string,
): Promise<string[]> {
  const written: string[] = [];

  for (const slice of slices) {
    const dest = join(targetDir, basename(slice.sourcePath));
    await safeWrite(dest, slice.content);
    written.push(dest);
  }

  return written;
}

// ── Helpers ──

/** Compute a relative import specifier from `fromDir` to `targetPath`. */
function toRelativeSpecifier(fromDir: string, targetPath: string): string {
  let rel = relative(fromDir, targetPath);
  // Ensure it starts with ./ or ../
  if (!rel.startsWith('.')) {
    rel = './' + rel;
  }
  // Normalise to posix separators
  return rel.replace(/\\/g, '/');
}
