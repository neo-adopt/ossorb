import { relative, resolve, dirname, join } from 'node:path';

/**
 * Deterministic import path rewriting.
 *
 * For each rule, find all import/require statements where the specifier
 * matches `rule.from` and replace with `rule.to`. Handles:
 *   - import ... from 'path'  (single and double quotes)
 *   - require('path')
 *   - import('path')          (dynamic imports)
 */
export function renameImports(
  content: string,
  rules: Array<{ from: string; to: string }>,
): string {
  let result = content;
  for (const rule of rules) {
    // Escape special regex characters in the "from" specifier
    const escaped = rule.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    // Match the specifier inside quotes for:
    //   import ... from 'specifier'
    //   import ... from "specifier"
    //   require('specifier')
    //   require("specifier")
    //   import('specifier')
    //   import("specifier")
    const pattern = new RegExp(
      `(?<=(?:from\\s+|require\\(|import\\()(['"]))(${escaped})(?=\\1)`,
      'g',
    );

    result = result.replace(pattern, rule.to);
  }
  return result;
}

/**
 * Adjust relative import paths (starting with `.`) when a file moves
 * from `oldDir` to `newDir`. Computes the new relative path and replaces.
 */
export function rewriteRelativeImports(
  content: string,
  oldDir: string,
  newDir: string,
): string {
  // Match relative specifiers inside quotes after from/require/import(
  const pattern =
    /(?<=(?:from\s+|require\(|import\()(['"]))(\.\.?\/[^'"]*?)(?=\1)/g;

  return content.replace(pattern, (match) => {
    // Resolve the absolute target the old import pointed to
    const absoluteTarget = resolve(oldDir, match);
    // Compute the new relative path from the new directory
    let newRel = relative(newDir, absoluteTarget);
    // Ensure it starts with ./ or ../
    if (!newRel.startsWith('.')) {
      newRel = './' + newRel;
    }
    // Normalise to posix separators
    return newRel.replace(/\\/g, '/');
  });
}
