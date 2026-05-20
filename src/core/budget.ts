import type { BudgetMode, BudgetConfig } from './types.js';

const PRESETS: Record<BudgetMode, BudgetConfig> = {
  tiny: {
    mode: 'tiny',
    maxTokensPerFile: 200,
    maxTotalTokens: 2_000,
    fetchStrategy: 'signatures',
  },
  normal: {
    mode: 'normal',
    maxTokensPerFile: 2_000,
    maxTotalTokens: 20_000,
    fetchStrategy: 'slices',
  },
  deep: {
    mode: 'deep',
    maxTokensPerFile: 10_000,
    maxTotalTokens: 100_000,
    fetchStrategy: 'full',
  },
};

export function getBudget(mode: BudgetMode = 'normal'): BudgetConfig {
  return PRESETS[mode];
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function shouldFetchFile(
  currentTokens: number,
  budget: BudgetConfig,
): boolean {
  return currentTokens < budget.maxTotalTokens;
}

export function truncateToBudget(content: string, budget: BudgetConfig): string {
  const maxChars = budget.maxTokensPerFile * 4;
  if (content.length <= maxChars) return content;
  return content.slice(0, maxChars) + '\n// ... truncated by budget';
}
