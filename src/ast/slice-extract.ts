/**
 * Budget-aware extraction that combines symbol and dependency extraction
 * to produce FileSlice objects suitable for the summarization phase.
 */

import type { BudgetConfig, FileSlice, SymbolInfo } from '../core/types.js';
import { truncateToBudget } from '../core/budget.js';
import { extractSymbols } from './symbols.js';
import { extractImports } from './deps.js';
import { normalizeLanguage } from './parse.js';

/**
 * Extract a complete FileSlice from source code, respecting budget constraints.
 *
 * The `fetchStrategy` on the budget controls how much source is kept:
 *   - `'signatures'` — only declaration signatures, no bodies
 *   - `'slices'`     — full bodies for exported symbols only
 *   - `'full'`       — the entire file content
 */
export function extractSlices(
  content: string,
  path: string,
  language: string,
  budget: BudgetConfig,
): FileSlice {
  const lang = normalizeLanguage(language);
  const symbols = extractSymbols(content, lang);
  const imports = extractImports(content, lang);
  const lines = content.split('\n');

  let sliceContent: string;

  switch (budget.fetchStrategy) {
    case 'signatures': {
      sliceContent = symbols
        .map((s) => s.signature)
        .join('\n');
      break;
    }

    case 'slices': {
      // Include full source for exported symbols only
      const parts: string[] = [];
      for (const sym of symbols) {
        if (!sym.exported) continue;
        const body = lines.slice(sym.startLine - 1, sym.endLine).join('\n');
        parts.push(body);
      }
      sliceContent = parts.join('\n\n');
      break;
    }

    case 'full': {
      sliceContent = content;
      break;
    }

    default: {
      // Defensive: treat unknown strategies as signatures
      sliceContent = symbols
        .map((s) => s.signature)
        .join('\n');
    }
  }

  sliceContent = truncateToBudget(sliceContent, budget);

  return {
    path,
    symbols,
    content: sliceContent,
    imports,
    language: lang,
  };
}

/**
 * Extract a single symbol's full source code by name.
 *
 * Returns the declaration and body as a string, or `null` if the symbol
 * is not found.
 */
export function extractSymbolByName(
  content: string,
  symbolName: string,
  language: string,
): string | null {
  const symbols = extractSymbols(content, language);
  const lines = content.split('\n');

  const target = symbols.find((s) => s.name === symbolName);
  if (!target) return null;

  return lines.slice(target.startLine - 1, target.endLine).join('\n');
}
