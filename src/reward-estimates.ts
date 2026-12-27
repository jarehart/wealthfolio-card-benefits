import type { Account, CashActivity } from '@wealthfolio/addon-sdk';
import { decimalUnits, formatUnits, positiveDecimal } from '../shared/addon-values.ts';
import { balance } from '../shared/balance-history.ts';
import { readActivityPages, readCard, type SpendingSearch } from './benefits.ts';
import { programs, suggestProgram } from './catalog.ts';
import { detectEarnCategory, earnLabels, rates, type EarnCategory, type Rate, type Unit } from './earn-rates.ts';
import { earnRuleEvidence, matchesEarnRule, spendingCategoryIds, type CategoryPaths, type EarnRule, type RuleEvidence } from './earn-rules.ts';
import { earnCardKey, earnOverrideKey, type Reward, type Wallet } from './rewards.ts';

type EarnBucket = { category: EarnCategory; perDollar: string; spend: bigint; earned: bigint };
type EstimateCard = { account: Account; product: string; programId: string; terms: string; rate: Rate };

export type EarnTransaction = {
  id: string;
  date: string;
  label: string;
  hasTransactionText: boolean;
  amount: bigint;
  automatic: string;
  category: Exclude<EarnCategory, 'manual' | 'rule'>;
  rule?: EarnRule;
  evidence: RuleEvidence;
  override?: string;
  earned: bigint;
};

const scale = decimalUnits('1');
const hundredth = decimalUnits('0.01');

export function displayRateInput(perDollar: string, unit: Unit) {
  if (unit !== 'cash') return perDollar;
  return formatUnits(decimalUnits(perDollar) * 100n, '').trim().replace(/,/g, '').replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

export function formatEarnRate(perDollar: string, unit: Unit) {
  return `${displayRateInput(perDollar, unit)}${unit === 'cash' ? '%' : '×'}`;
}

export function valuationRates(wallet?: Wallet) {
  const legacy = wallet?.centsPerPoint;
  const pointsUse = wallet?.valuation?.pointsUse ?? (legacy && legacy !== '1' ? legacy : '1.5');
  const cashOut = wallet?.valuation?.cashOut ?? '1';
  return { cashOut, pointsUse };
}

export type Valuation = ReturnType<typeof valuationRates>;

export function pointsCashValue(value: bigint, cents: string) {
  return value * decimalUnits(cents) / (scale * 100n);
}

export function roundToHundredth(value: bigint) {
  const half = hundredth / 2n;
  return (value < 0n ? value - half : value + half) / hundredth * hundredth;
}

export function formatEarnings(value: bigint, unit: Unit, currency = 'USD') {
  const rounded = roundToHundredth(value);
  return unit === 'cash' ? formatUnits(rounded, currency)
    : `${formatUnits(rounded, '').trim().replace(/\.00$/, '')} ${unit}`;
}

export function redemptionRange(value: bigint, valuation: Valuation) {
  const cash = roundToHundredth(pointsCashValue(value, valuation.cashOut));
  const points = roundToHundredth(pointsCashValue(value, valuation.pointsUse));
  const low = cash < points ? cash : points;
  const high = cash > points ? cash : points;
  return low === high ? formatUnits(low, 'USD') : `${formatUnits(low, 'USD')}–${formatUnits(high, '').trim()}`;
}

export function recordedBalances(rewards: Reward[]) {
  return rewards.map((reward) => ({
    id: reward.id, pool: reward.name, unit: reward.units, currency: reward.currency ?? 'USD',
    amount: balance(reward.history), asOf: reward.history.at(-1)?.date,
  }));
}

export function eligibleSpend(activity: CashActivity, currency: string) {
  const type = activity.activityTypeOverride || activity.activityType;
  const memo = activity.description ?? '';
  const amount = activity.amount?.replace(/^[+-]/, '');
  if (activity.status !== 'POSTED' || activity.currency !== currency || activity.cashFlowBucket !== 'spending' ||
      activity.transferLinkStatus === 'linked' || !amount || !positiveDecimal.test(amount) ||
      /\b(?:annual(?: card(?:member)?| membership)?|membership|late|interest|foreign transaction)[ _-]+(?:fee|charge)\b|\b(?:cash advance|balance transfer|card payment|payment received|autopay|interest charge)\b/i.test(memo)) return 0n;
  if (type === 'WITHDRAWAL' && activity.netAmount < 0) return decimalUnits(amount);
  const refund = /^refund$/i.test(activity.subtype ?? '') || /\b(?:refund|returned purchase|merchandise return)\b/i.test(memo);
  return type === 'CREDIT' && activity.netAmount > 0 && refund && !/\b(?:fee|credit|rebate|rewards) refund\b/i.test(memo)
    ? -decimalUnits(amount) : 0n;
}

export function estimateEarned(cards: EstimateCard[], entries: CashActivity[], settings: Pick<Wallet, 'earnOverrides' | 'earnRules'> = {},
  categoryPaths: CategoryPaths = new Map()) {
  const byId = new Map(cards.map((card) => [card.account.id, {
    ...card, rules: settings.earnRules?.[earnCardKey(card.account.id, card.programId)] ?? [],
    transactions: [] as EarnTransaction[], buckets: new Map<string, EarnBucket>(),
  }]));
  for (const activity of entries) {
    const current = byId.get(activity.accountId);
    if (!current) continue;
    const net = eligibleSpend(activity, current.account.currency);
    if (net === 0n) continue;
    const categoryIds = spendingCategoryIds(activity);
    const evidence = earnRuleEvidence(activity, categoryIds);
    const text = [activity.payee?.name, activity.importedPayee, activity.description, activity.notes]
      .map((value) => value?.trim()).find(Boolean);
    const assignedCategories = [...new Set(categoryIds)];
    const spendingCategory = assignedCategories.length === 1 ? categoryPaths.get(assignedCategories[0]) : undefined;
    const kind = net < 0n ? 'Refund' : 'Purchase';
    const label = text ?? (spendingCategory ? `${spendingCategory.split(' / ').at(-1)} · ${kind}` : `Card ${kind.toLowerCase()}`);
    const category = detectEarnCategory(current.rate, activity, categoryIds);
    const rule = current.rules.find((option) => matchesEarnRule(option, evidence, categoryPaths));
    const automatic = category === 'other' ? current.rate.perDollar : current.rate.categories?.[category] ?? current.rate.perDollar;
    const override = settings.earnOverrides?.[earnOverrideKey(activity.accountId, current.programId, activity.id)];
    const perDollar = override ?? rule?.perDollar ?? automatic;
    const appliedCategory = override !== undefined ? 'manual' : rule ? 'rule' : category;
    const bucketKey = `${appliedCategory}:${perDollar}`;
    const bucket = current.buckets.get(bucketKey) ?? { category: appliedCategory, perDollar, spend: 0n, earned: 0n };
    const earned = net * decimalUnits(perDollar) / scale;
    bucket.spend += net;
    bucket.earned += earned;
    current.buckets.set(bucketKey, bucket);
    current.transactions.push({
      id: activity.id, date: activity.activityDate.slice(0, 10),
      label, hasTransactionText: Boolean(text),
      amount: net, automatic, category, rule, override, evidence, earned,
    });
  }
  const order = Object.keys(earnLabels);
  return [...byId.values()].map(({ buckets, ...card }) => {
    const breakdown = [...buckets.values()].sort((a, b) => order.indexOf(a.category) - order.indexOf(b.category));
    const earned = breakdown.reduce((total, bucket) => total + bucket.earned, 0n);
    return { ...card, breakdown, earned };
  });
}

export function earnedByProgram(estimates: ReturnType<typeof estimateEarned>) {
  const totals = new Map<string, { id: string; pool: string; unit: Unit; currency: string; amount: bigint }>();
  for (const { rate, account, earned } of estimates) {
    const { pool, unit } = rate;
    const id = JSON.stringify([pool, unit, account.currency]);
    const total = totals.get(id) ?? { id, pool, unit, currency: account.currency, amount: 0n };
    total.amount += earned;
    totals.set(id, total);
  }
  return [...totals.values()].sort((a, b) => a.pool.localeCompare(b.pool));
}

export async function readEarnings(
  accounts: Account[], enrolled: string[], search: SpendingSearch,
  readSettings: (key: string) => Promise<string | null>, asOf: string,
) {
  const active = accounts.filter((account) => account.isActive && !account.isArchived);
  const cards = (await Promise.all(active.map(async (account) => {
    if (account.currency !== 'USD' || !enrolled.includes(account.id)) return [];
    const card = readCard(await readSettings(`card-v1:${account.id}`));
    const product = programs.find(({ id }) => id === card.programId) ?? suggestProgram(account.name);
    const rate = product && rates[product.id];
    return product && rate ? [{ account, product: `${product.issuer} ${product.name}`, programId: product.id, terms: product.url, rate }] : [];
  }))).flat();
  const entries = cards.length ? await readActivityPages(search, {
    accountIds: cards.map(({ account }) => account.id), activityTypes: ['WITHDRAWAL', 'CREDIT'],
    startDate: `${asOf.slice(0, 4)}-01-01T00:00:00Z`, endDate: `${asOf}T23:59:59.999Z`,
  }) : [];
  return { cards, entries, excluded: active.length - cards.length };
}

export type Earnings = Awaited<ReturnType<typeof readEarnings>>;
