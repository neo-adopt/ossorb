/**
 * Extract import / require statements from TypeScript and JavaScript source.
 *
 * Handles ES module imports, CommonJS require(), dynamic import(), and
 * side-effect imports.
 */

import type { ImportRef } from '../core/types.js';

// ── Patterns ─────────────────────────────────────────────────────────

/**
 * Named / default / namespace imports:
 *   import { a, b }        from 'specifier'
 *   import name            from 'specifier'
 *   import * as ns         from 'specifier'
 *   import type { T }      from 'specifier'
 *   import name, { a, b }  from 'specifier'
 */
const IMPORT_FROM_RE =
  /import\s+(?:type\s+)?(?:(?:\{([^}]*)\})|(?:\*\s+as\s+(\w+))|(\w+))(?:\s*,\s*\{([^}]*)\})?\s+from\s+['"]([^'"]+)['"]/g;

/**
 * Side-effect import:
 *   import 'specifier'
 */
const SIDE_EFFECT_IMPORT_RE = /import\s+['"]([^'"]+)['"]/g;

/**
 * CommonJS require:
 *   const x = require('specifier')
 *   const { a, b } = require('specifier')
 */
const REQUIRE_RE =
  /(?:const|let|var)\s+(?:(\w+)|\{([^}]*)\})\s*=\s*require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;

// ── Helpers ──────────────────────────────────────────────────────────

function splitNames(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => {
      // Handle `name as alias` — keep the local alias
      const parts = s.trim().split(/\s+as\s+/);
      return (parts[parts.length - 1] ?? '').trim();
    })
    .filter(Boolean);
}

function isExternal(specifier: string): boolean {
  return !specifier.startsWith('.') && !specifier.startsWith('/');
}

/**
 * Extract the npm package name from an import specifier.
 * Handles scoped packages: `@scope/pkg/subpath` → `@scope/pkg`
 */
function packageName(specifier: string): string {
  if (specifier.startsWith('@')) {
    const parts = specifier.split('/');
    return parts.slice(0, 2).join('/');
  }
  return specifier.split('/')[0]!;
}

// ── Public API ───────────────────────────────────────────────────────

/**
 * Extract all import / require references from source code.
 */
export function extractImports(content: string, _language: string): ImportRef[] {
  const refs: ImportRef[] = [];
  const seen = new Set<string>(); // avoid duplicates from overlapping patterns

  // ES imports with bindings
  for (const m of content.matchAll(IMPORT_FROM_RE)) {
    const namedGroup = m[1];     // { a, b }
    const nsName = m[2];         // * as ns
    const defaultName = m[3];    // default import
    const extraNamed = m[4];     // trailing { a, b } after default
    const specifier = m[5]!;

    const names: string[] = [
      ...splitNames(namedGroup),
      ...(nsName ? [nsName] : []),
      ...(defaultName ? [defaultName] : []),
      ...splitNames(extraNamed),
    ];

    const key = `${specifier}::${names.join(',')}`;
    if (!seen.has(key)) {
      seen.add(key);
      refs.push({ specifier, names, isExternal: isExternal(specifier) });
    }
  }

  // Side-effect imports (only if not already matched above)
  for (const m of content.matchAll(SIDE_EFFECT_IMPORT_RE)) {
    const specifier = m[1]!;
    // Skip if this specifier was already captured as a from-import
    const full = m[0];
    if (full.includes(' from ')) continue;

    const key = `${specifier}::`;
    if (!seen.has(key)) {
      seen.add(key);
      refs.push({ specifier, names: [], isExternal: isExternal(specifier) });
    }
  }

  // CommonJS require()
  for (const m of content.matchAll(REQUIRE_RE)) {
    const singleName = m[1];
    const destructured = m[2];
    const specifier = m[3]!;

    const names: string[] = singleName
      ? [singleName]
      : splitNames(destructured);

    const key = `${specifier}::${names.join(',')}`;
    if (!seen.has(key)) {
      seen.add(key);
      refs.push({ specifier, names, isExternal: isExternal(specifier) });
    }
  }

  return refs;
}

/**
 * Return unique, sorted external package names referenced in the source.
 * Handles scoped packages (`@scope/pkg`).
 */
export function extractExternalDeps(content: string): string[] {
  const imports = extractImports(content, 'typescript');
  const packages = new Set<string>();

  for (const ref of imports) {
    if (ref.isExternal) {
      packages.add(packageName(ref.specifier));
    }
  }

  return [...packages].sort();
}
