/**
 * Extract function / class / type / interface / const / enum declarations
 * from TypeScript and JavaScript source code using regex patterns.
 *
 * Designed to be replaced by tree-sitter queries later — the public API
 * (extractSymbols) stays the same.
 */

import type { SymbolInfo } from '../core/types.js';
import { parseSource } from './parse.js';

// ── Pattern definitions ──────────────────────────────────────────────

/**
 * Each pattern captures:
 *   1. optional "export" / "export default"
 *   2. the keyword (function, class, etc.)
 *   3. the symbol name
 */
interface DeclPattern {
  regex: RegExp;
  kind: SymbolInfo['kind'];
  /** If true the declaration always ends on the same line (e.g. `type X = ...;`). */
  singleLine?: boolean;
}

const DECL_PATTERNS: DeclPattern[] = [
  // export async function name(
  {
    regex:
      /^(?<exp>export\s+(?:default\s+)?)?(?:async\s+)?function\s*(?:\*\s*)?(?<name>\w+)/,
    kind: 'function',
  },
  // export class Name
  {
    regex: /^(?<exp>export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+(?<name>\w+)/,
    kind: 'class',
  },
  // export interface Name
  {
    regex: /^(?<exp>export\s+(?:default\s+)?)?interface\s+(?<name>\w+)/,
    kind: 'interface',
  },
  // export type Name =
  {
    regex: /^(?<exp>export\s+(?:default\s+)?)?type\s+(?<name>\w+)\s*(?:<[^>]*>\s*)?=/,
    kind: 'type',
    singleLine: true,
  },
  // export enum Name
  {
    regex: /^(?<exp>export\s+(?:default\s+)?)?(?:const\s+)?enum\s+(?<name>\w+)/,
    kind: 'enum',
  },
  // export const name =  /  export let name =  /  export var name =
  {
    regex:
      /^(?<exp>export\s+(?:default\s+)?)?(?:const|let|var)\s+(?<name>\w+)\s*(?::\s*[^=]+)?\s*=/,
    kind: 'const',
  },
];

// ── Helpers ──────────────────────────────────────────────────────────

/**
 * Starting from `startLine`, find the line where brace-depth returns to 0.
 * If the opening `{` is on the start line, depth starts at whatever that
 * line contributes; otherwise we scan forward until we hit the first `{`.
 */
function findEndByBraceDepth(lines: string[], startLine: number): number {
  let depth = 0;
  let opened = false;

  for (let i = startLine; i < lines.length; i++) {
    const line = lines[i];
    for (const ch of line) {
      if (ch === '{') {
        depth++;
        opened = true;
      } else if (ch === '}') {
        depth--;
        if (opened && depth === 0) {
          return i;
        }
      }
    }
  }

  // If we never found a matching close-brace, return the start line.
  return startLine;
}

/**
 * For type aliases and other single-line declarations, find the line that
 * ends with a semicolon (handling multi-line type aliases).
 */
function findEndBySemicolon(lines: string[], startLine: number): number {
  for (let i = startLine; i < lines.length; i++) {
    if (lines[i].trimEnd().endsWith(';')) {
      return i;
    }
  }
  return startLine;
}

/**
 * Build the signature string from the declaration line up to the first
 * opening brace or semicolon. Multi-line signatures (e.g. long parameter
 * lists) are joined into a single line.
 */
function buildSignature(lines: string[], startLine: number, singleLine: boolean): string {
  if (singleLine) {
    // For types we show the full declaration
    const parts: string[] = [];
    for (let i = startLine; i < lines.length; i++) {
      parts.push(lines[i].trim());
      if (lines[i].trimEnd().endsWith(';')) break;
    }
    return parts.join(' ');
  }

  // For functions/classes/interfaces/enums, collect up to the opening brace
  const parts: string[] = [];
  for (let i = startLine; i < lines.length; i++) {
    const line = lines[i];
    const braceIdx = line.indexOf('{');
    if (braceIdx !== -1) {
      const before = line.slice(0, braceIdx).trim();
      if (before) parts.push(before);
      break;
    }
    parts.push(line.trim());
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

// ── Main export ──────────────────────────────────────────────────────

/**
 * Extract all top-level symbol declarations from TypeScript / JavaScript source.
 */
export function extractSymbols(content: string, language: string): SymbolInfo[] {
  const parsed = parseSource(content, language);
  const { lines } = parsed;
  const symbols: SymbolInfo[] = [];

  // Track which lines have already been claimed by a symbol so we don't
  // create overlapping entries from nested matches.
  const claimed = new Set<number>();

  for (let i = 0; i < lines.length; i++) {
    if (claimed.has(i)) continue;

    const trimmed = lines[i].trimStart();

    // Skip lines that are clearly not declarations
    if (
      trimmed.startsWith('//') ||
      trimmed.startsWith('*') ||
      trimmed.startsWith('/*') ||
      trimmed === ''
    ) {
      continue;
    }

    for (const pattern of DECL_PATTERNS) {
      const match = trimmed.match(pattern.regex);
      if (!match?.groups) continue;

      const name = match.groups['name'] ?? 'default';
      const exported = !!match.groups['exp'];
      const startLine = i + 1; // 1-based

      let endLine: number;
      if (pattern.singleLine) {
        endLine = findEndBySemicolon(lines, i) + 1; // 1-based
      } else {
        endLine = findEndByBraceDepth(lines, i) + 1; // 1-based
      }

      const signature = buildSignature(lines, i, pattern.singleLine ?? false);

      symbols.push({
        name,
        kind: pattern.kind,
        exported,
        startLine,
        endLine,
        signature,
      });

      // Claim the range so inner declarations don't appear as top-level
      for (let j = i; j < endLine; j++) {
        claimed.add(j);
      }

      break; // first matching pattern wins for this line
    }
  }

  return symbols;
}
