// ── Budget ──

export type BudgetMode = 'tiny' | 'normal' | 'deep';

export interface BudgetConfig {
  mode: BudgetMode;
  maxTokensPerFile: number;
  maxTotalTokens: number;
  fetchStrategy: 'signatures' | 'slices' | 'full';
}

// ── License ──

export type LicensePolicy = 'permissive' | 'copyleft' | 'any';

export interface License {
  id: string;
  name: string;
  spdxId: string;
  category: LicensePolicy;
}

// ── Search Phase ──

export interface RepoCandidate {
  owner: string;
  name: string;
  fullName: string;
  description: string;
  url: string;
  stars: number;
  license: License;
  lastUpdated: string;
  language: string;
  topics: string[];
  readmeExcerpt: string;
  defaultBranch: string;
}

export interface SearchPhaseResult {
  query: string;
  candidates: RepoCandidate[];
  selectedRepos: string[];
  timestamp: string;
}

// ── Slice Phase ──

export interface FileTreeEntry {
  path: string;
  type: 'file' | 'dir';
  size?: number;
}

export interface SymbolInfo {
  name: string;
  kind: 'function' | 'class' | 'type' | 'interface' | 'const' | 'enum' | 'variable';
  exported: boolean;
  startLine: number;
  endLine: number;
  signature: string;
}

export interface ImportRef {
  specifier: string;
  names: string[];
  isExternal: boolean;
}

export interface FileSlice {
  path: string;
  symbols: SymbolInfo[];
  content: string;
  imports: ImportRef[];
  language: string;
}

export interface SlicePhaseResult {
  repo: string;
  commit: string;
  fileTree: FileTreeEntry[];
  slices: FileSlice[];
  budget: BudgetConfig;
  timestamp: string;
}

// ── Summarize Phase ──

export interface DepGraphNode {
  path: string;
  imports: string[];
  importedBy: string[];
  externalDeps: string[];
  symbols: string[];
}

export interface RepoSummary {
  repo: string;
  commit: string;
  description: string;
  architecture: string;
  entryPoints: string[];
  depGraph: DepGraphNode[];
  externalDeps: string[];
  hookPoints: string[];
  cachedAt: string;
}

// ── Plan Phase ──

export interface RenameRule {
  from: string;
  to: string;
  scope: 'symbol' | 'file' | 'import';
}

export interface FileMove {
  from: string;
  to: string;
}

export interface AdaptationPlan {
  repo: string;
  commit: string;
  fileMoves: FileMove[];
  renames: RenameRule[];
  importRewrites: Array<{ from: string; to: string }>;
  depsToAdd: string[];
  depsToRemove: string[];
  formattingNotes: string;
  testExpectations: string[];
  humanNotes: string;
  approved: boolean;
}

// ── Patch Phase ──

export interface PatchResult {
  branchName: string;
  filesWritten: string[];
  diffStat: { additions: number; deletions: number; filesChanged: number };
  testsPassed: boolean | null;
  compilePassed: boolean | null;
  errors: string[];
  provenance: ProvenanceEntry[];
}

// ── Provenance ──

export interface ProvenanceEntry {
  sourceRepo: string;
  sourceCommit: string;
  sourcePath: string;
  sourceUrl: string;
  license: string;
  extractedAt: string;
}
