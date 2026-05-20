import type { RenameRule } from '../core/types.js';

/**
 * Rename symbols using word-boundary matching, with a basic heuristic
 * to avoid renaming inside comments.
 *
 * For each rule where `rule.scope === 'symbol'`:
 *   - Build a word-boundary regex: \b{rule.from}\b
 *   - Replace all occurrences with rule.to
 *   - Skip lines inside single-line comments (//) and block comments
 */
export function renameSymbols(content: string, rules: RenameRule[]): string {
  const symbolRules = rules.filter((r) => r.scope === 'symbol');
  if (symbolRules.length === 0) return content;

  const lines = content.split('\n');
  let inBlockComment = false;
  const result: string[] = [];

  for (const line of lines) {
    // Track block comment state
    if (inBlockComment) {
      const endIdx = line.indexOf('*/');
      if (endIdx !== -1) {
        // Block comment ends on this line. Everything before */ (inclusive) is comment.
        // Only apply renames to the part after the block comment.
        const commentPart = line.slice(0, endIdx + 2);
        let codePart = line.slice(endIdx + 2);
        inBlockComment = false;

        // Check if another block comment opens after the close
        const newOpen = codePart.indexOf('/*');
        if (newOpen !== -1) {
          const beforeNew = codePart.slice(0, newOpen);
          const afterNew = codePart.slice(newOpen);
          codePart = applySymbolRules(beforeNew, symbolRules) + afterNew;
          inBlockComment = afterNew.indexOf('*/') === -1;
        } else {
          codePart = applySymbolRules(codePart, symbolRules);
        }

        result.push(commentPart + codePart);
      } else {
        // Entire line is inside a block comment
        result.push(line);
      }
      continue;
    }

    // Check for single-line comment: skip the line if it starts with //
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//')) {
      result.push(line);
      continue;
    }

    // Check for block comment opening
    const blockStart = line.indexOf('/*');
    if (blockStart !== -1) {
      const blockEnd = line.indexOf('*/', blockStart + 2);
      if (blockEnd !== -1) {
        // Block comment opens and closes on the same line.
        // Apply renames to the parts outside the comment.
        const before = line.slice(0, blockStart);
        const comment = line.slice(blockStart, blockEnd + 2);
        const after = line.slice(blockEnd + 2);
        result.push(
          applySymbolRules(before, symbolRules) +
            comment +
            applySymbolRules(after, symbolRules),
        );
      } else {
        // Block comment starts but doesn't close on this line
        const before = line.slice(0, blockStart);
        const commentPart = line.slice(blockStart);
        result.push(applySymbolRules(before, symbolRules) + commentPart);
        inBlockComment = true;
      }
      continue;
    }

    // Normal code line: apply all symbol renames
    result.push(applySymbolRules(line, symbolRules));
  }

  return result.join('\n');
}

/**
 * Apply renameSymbols to every file in the map.
 * Returns a new map with updated contents.
 */
export function renameSymbolsInFiles(
  files: Map<string, string>,
  rules: RenameRule[],
): Map<string, string> {
  const result = new Map<string, string>();

  for (const [path, content] of files) {
    result.set(path, renameSymbols(content, rules));
  }

  return result;
}

// ── Helpers ──

function applySymbolRules(text: string, rules: RenameRule[]): string {
  let result = text;
  for (const rule of rules) {
    const escaped = rule.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`\\b${escaped}\\b`, 'g');
    result = result.replace(pattern, rule.to);
  }
  return result;
}
