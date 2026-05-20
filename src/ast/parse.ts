/**
 * Tree-sitter WASM wrapper with regex fallback.
 *
 * Currently uses regex-based parsing. The interface is designed so that
 * tree-sitter can replace the internals later without changing callers.
 */

export interface ParsedFile {
  language: string;
  lines: string[];
  // Future: tree-sitter Tree object will live here
  // tree?: TreeSitter.Tree;
}

const LANGUAGE_MAP: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  typescript: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  javascript: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  py: 'python',
  python: 'python',
  go: 'go',
  rs: 'rust',
  rust: 'rust',
  rb: 'ruby',
  ruby: 'ruby',
  java: 'java',
  kt: 'kotlin',
  kotlin: 'kotlin',
  c: 'c',
  cpp: 'cpp',
  h: 'c',
  hpp: 'cpp',
};

export function normalizeLanguage(lang: string): string {
  return LANGUAGE_MAP[lang.toLowerCase()] ?? lang.toLowerCase();
}

/**
 * Detect language from a file path's extension.
 */
export function languageFromPath(filePath: string): string {
  const ext = filePath.split('.').pop() ?? '';
  return normalizeLanguage(ext);
}

/**
 * Parse source code into a lightweight representation.
 *
 * Today this is a trivial split-by-newline. When tree-sitter WASM is
 * installed, this will return a full AST while keeping the same interface.
 */
export function parseSource(content: string, language: string): ParsedFile {
  return {
    language: normalizeLanguage(language),
    lines: content.split('\n'),
  };
}
