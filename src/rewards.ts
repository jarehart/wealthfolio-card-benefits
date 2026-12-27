import { z } from 'zod';
import { canonicalDecimal, decimalUnits } from '../shared/addon-values.ts';
import { amount, currency, date, history, name, note, openingBalance } from '../shared/balance-history.ts';
import type { Unit } from './earn-rates.ts';
import { earnRule, normalizeEarnText, type EarnRule } from './earn-rules.ts';

const rewardInput = z.object({
  name, units: z.enum(['points', 'miles', 'cash']), currency: currency.nullable(), balance: amount, date,
}).refine((value) => (value.units === 'cash') === Boolean(value.currency), {
  path: ['currency'], message: 'Cash balances need a currency.',
});
const perkInput = z.object({
  date, kind: z.enum(['Lounge visit', 'Other perk']), name, program: note,
  uses: z.coerce.number().int().min(1).max(100), note,
});
const reward = z.object({ name, units: z.enum(['points', 'miles', 'cash']), currency: currency.nullable(), id: name, history });
const perk = perkInput.extend({ id: name });
export const rewardsStorageKey = 'card-wallet-v1';
const wallet = z.object({
  version: z.literal(1), rewards: z.array(reward), perks: z.array(perk),
  centsPerPoint: amount.optional(),
  valuation: z.object({ cashOut: amount, pointsUse: amount }).optional(),
  earnOverrides: z.record(z.string(), amount).optional(),
  earnRules: z.record(z.string(), z.array(earnRule)).optional(),
});

export type Wallet = z.infer<typeof wallet>;
export type Reward = z.infer<typeof reward>;

export function readWallet(raw: string | null): Wallet {
  return raw === null ? { version: 1, rewards: [], perks: [] } : wallet.parse(JSON.parse(raw));
}

export function startReward(raw: object, id: string): Reward {
  const { date, balance, ...item } = rewardInput.parse(raw);
  return { ...item, id, history: openingBalance(date, balance) };
}

export function recordPerk(raw: object, id: string) {
  return perk.parse({ ...raw, id });
}

export function earnOverrideKey(accountId: string, programId: string, activityId: string) {
  return JSON.stringify([accountId, programId, activityId]);
}

export function earnCardKey(accountId: string, programId: string) {
  return JSON.stringify([accountId, programId]);
}

function readEarnRate(value: string, unit: Unit) {
  const input = value.trim();
  if (!/^\d{1,3}(?:\.\d{1,4})?$/.test(input) || decimalUnits(input) > decimalUnits('100')) {
    throw new Error('Enter a rate between 0 and 100, with up to four decimals.');
  }
  const rate = canonicalDecimal(input);
  if (unit !== 'cash') return rate;
  const [whole, fraction = ''] = rate.split('.');
  const digits = whole.padStart(3, '0');
  return canonicalDecimal(`${digits.slice(0, -2)}.${digits.slice(-2)}${fraction}`);
}

export function setEarnOverride(wallet: Wallet, key: string, value: string | null, unit: Unit): Wallet {
  const earnOverrides = { ...wallet.earnOverrides };
  if (value === null) delete earnOverrides[key];
  else earnOverrides[key] = readEarnRate(value, unit);
  return { ...wallet, earnOverrides };
}

export function changeEarnRules(wallet: Wallet, key: string, change: (rules: EarnRule[]) => EarnRule[]): Wallet {
  const earnRules = { ...wallet.earnRules };
  const rules = change(earnRules[key] ?? []);
  if (rules.length) earnRules[key] = rules;
  else delete earnRules[key];
  return { ...wallet, earnRules };
}

export function saveEarnRule(wallet: Wallet, key: string, draft: Omit<EarnRule, 'perDollar'>, value: string, unit: Unit) {
  const rule = earnRule.parse({ ...draft, perDollar: readEarnRate(value, unit) });
  const target = rule.kind === 'category' ? rule.target : normalizeEarnText(rule.target);
  if (!target) throw new Error('Enter a merchant name or words from a statement.');
  return changeEarnRules(wallet, key, (rules) => {
    const duplicate = rules.some((existing) => existing.id !== rule.id && existing.kind === rule.kind &&
      target === (rule.kind === 'category' ? existing.target : normalizeEarnText(existing.target)));
    if (duplicate) throw new Error('A rule already matches this. Edit the saved rule to change its rate.');
    return rules.some(({ id }) => id === rule.id) ? rules.map((existing) => existing.id === rule.id ? rule : existing) : [rule, ...rules];
  });
}
