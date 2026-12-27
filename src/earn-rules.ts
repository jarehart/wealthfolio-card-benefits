import type { CashActivity, SpendCategory } from '@wealthfolio/addon-sdk';
import { z } from 'zod';
import { amount } from '../shared/balance-history.ts';

export const earnRule = z.object({
  id: z.string().min(1),
  kind: z.enum(['merchant', 'category', 'statement']),
  target: z.string().trim().min(1, 'Choose a category or enter text to match.').max(240),
  label: z.string().trim().min(1).max(240),
  perDollar: amount,
});

export type EarnRule = z.infer<typeof earnRule>;
export type RuleMatch = Pick<EarnRule, 'kind' | 'target'>;
export type CategoryPaths = ReadonlyMap<string, string>;

export function normalizeEarnText(text: string) {
  return text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function spendingCategoryIds(activity: CashActivity) {
  const splits = activity.splits.filter(({ taxonomyId }) => taxonomyId === 'spending_categories');
  return (splits.length ? splits : activity.assignments.filter(({ taxonomyId }) => taxonomyId === 'spending_categories'))
    .map(({ categoryId }) => categoryId);
}

export function spendingCategoryPaths(categories: SpendCategory[]) {
  return new Map(categories.map(({ categoryId, path }) => [categoryId, path]));
}

export function earnRuleEvidence(activity: CashActivity, categoryIds: string[]) {
  const merchants = [...new Set([activity.payee?.name, activity.importedPayee]
    .flatMap((label) => label?.trim() || []))];
  return {
    merchants,
    statement: activity.description ?? '',
    categoryIds,
  };
}

export type RuleEvidence = ReturnType<typeof earnRuleEvidence>;

export function matchesEarnRule(rule: RuleMatch, evidence: RuleEvidence, categoryPaths: CategoryPaths) {
  if (rule.kind === 'category') {
    const parent = categoryPaths.get(rule.target);
    return evidence.categoryIds.length > 0 && evidence.categoryIds.every((id) =>
      id === rule.target || Boolean(parent && categoryPaths.get(id)?.startsWith(`${parent} / `)));
  }
  const target = normalizeEarnText(rule.target);
  if (!target) return false;
  if (rule.kind === 'merchant') return evidence.merchants.some((name) => normalizeEarnText(name) === target);
  return ` ${normalizeEarnText(evidence.statement)} `.includes(` ${target} `);
}

export const earnRuleLabels: Record<EarnRule['kind'], string> = {
  merchant: 'Merchant',
  category: 'Spending category',
  statement: 'Statement text',
};
