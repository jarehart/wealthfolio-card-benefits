import type { CashActivity, CashActivitySearchRequest, CashActivitySearchResponse } from '@wealthfolio/addon-sdk';
import { z } from 'zod';
import { canonicalDecimal, decimalUnits, positiveDecimal, validDate } from '../shared/addon-values.ts';

export const frequencies = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  'half-year': 'Every six months',
  yearly: 'Calendar year',
  anniversary: 'Anniversary year',
  once: 'One time',
} as const;

const date = z.string().refine(validDate, 'Enter a valid date.');
const decimal = z.string().regex(positiveDecimal).transform(canonicalDecimal);
export const benefitSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(1).max(100),
  match: z.string().trim().min(1).max(120),
  cap: decimal.refine((value) => decimalUnits(value) > 0n, 'Enter a positive limit.'),
  cadence: z.enum(Object.keys(frequencies) as (keyof typeof frequencies)[]),
  startsOn: date,
  endsOn: date.nullable(),
  anniversaryAnchor: date.optional(),
  estimatedWindow: z.boolean().optional(),
  multiYear: z.boolean().optional(),
  tsaCap: decimal.optional(),
  preset: z.object({
    programId: z.string().min(1), creditId: z.string().min(1), checkedOn: date,
    source: z.url({ protocol: /^https$/ }),
  }).optional(),
}).refine(({ startsOn, endsOn, cadence }) => (!endsOn || endsOn >= startsOn) && (cadence !== 'once' || endsOn !== null), {
  message: 'A one-time credit needs an end date. End dates must follow the start date.',
  path: ['endsOn'],
});

const matchDecision = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('confirmed'), benefitId: z.string(), date, sourceAmount: decimal, amount: decimal }),
  z.object({ kind: z.literal('dismissed') }),
]);

export const cardSchema = z.object({
  version: z.literal(1),
  programId: z.string().optional(),
  anniversaryAnchor: date.optional(),
  benefits: z.array(benefitSchema),
  fees: z.record(z.string().regex(/^\d{4}$/), decimal),
  decisions: z.record(z.string(), matchDecision),
});

export type Card = z.infer<typeof cardSchema>;
export type Benefit = z.infer<typeof benefitSchema>;
export type Window = { benefit: Benefit; start: string; end: string; key: string };
export type Credit = { id: string; date: string; text: string; amount: string; memo?: string; refund?: boolean };
export type AnnualFee = Pick<Credit, 'id' | 'date' | 'text' | 'amount'> & { refund: boolean };
type Match = { window: Window; available: bigint };
export type ReviewedCredit = Credit & {
  options: Match[];
  decision?: Card['decisions'][string];
  counted: bigint;
  automatic?: string;
};

export function readCard(raw: string | null): Card {
  return raw === null
    ? { version: 1, benefits: [], fees: {}, decisions: {} }
    : cardSchema.parse(JSON.parse(raw));
}

function decisionFor(card: Card, id: string) {
  return Object.hasOwn(card.decisions, id) ? card.decisions[id] : undefined;
}

function previousDay(date: string) {
  const timestamp = new Date(`${date}T00:00:00Z`);
  timestamp.setUTCDate(timestamp.getUTCDate() - 1);
  return timestamp.toISOString().slice(0, 10);
}

function anniversary(start: string, year: number) {
  const month = start.slice(5, 7);
  const day = Math.min(Number(start.slice(8)), new Date(Date.UTC(year, Number(month), 0)).getUTCDate());
  return `${year}-${month}-${String(day).padStart(2, '0')}`;
}

const monthWidths = { monthly: 1, quarterly: 3, 'half-year': 6, yearly: 12 };

export function benefitWindow(benefit: Benefit, date: string): Window | null {
  if (date < benefit.startsOn || (benefit.endsOn && date > benefit.endsOn)) return null;
  const year = Number(date.slice(0, 4));
  let start = benefit.startsOn;
  let end = benefit.endsOn ?? date;
  if (benefit.cadence === 'anniversary') {
    const anchor = benefit.anniversaryAnchor ?? benefit.startsOn;
    const startYear = date < anniversary(anchor, year) ? year - 1 : year;
    start = anniversary(anchor, startYear);
    end = previousDay(anniversary(anchor, startYear + 1));
  } else if (benefit.cadence !== 'once') {
    const width = monthWidths[benefit.cadence];
    const month = Math.floor((Number(date.slice(5, 7)) - 1) / width) * width;
    start = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    end = new Date(Date.UTC(year, month + width, 0)).toISOString().slice(0, 10);
  }
  if (start < benefit.startsOn) start = benefit.startsOn;
  if (benefit.endsOn && end > benefit.endsOn) end = benefit.endsOn;
  return { benefit, start, end, key: `${benefit.id}:${start}` };
}

export function reportWindows(benefits: Benefit[], year: string) {
  if (!validDate(`${year}-01-01`)) return [];
  const yearStart = `${year}-01-01`;
  const yearEnd = `${year}-12-31`;
  const windows = new Map<string, Window>();
  for (const benefit of benefits) {
    const dates = [...Array.from({ length: 12 }, (_, month) =>
      `${year}-${String(month + 1).padStart(2, '0')}-01`), yearEnd];
    if (benefit.startsOn >= yearStart && benefit.startsOn <= yearEnd) dates.push(benefit.startsOn);
    if (benefit.cadence === 'anniversary') dates.push(anniversary(benefit.anniversaryAnchor ?? benefit.startsOn, Number(year)));
    for (const date of dates) {
      const window = benefitWindow(benefit, date);
      if (window) windows.set(window.key, window);
    }
  }
  return [...windows.values()].sort((a, b) => a.end.localeCompare(b.end) || a.benefit.name.localeCompare(b.benefit.name));
}

function postedAmount(activity: CashActivity, accountId: string, currency: string) {
  const amount = activity.amount?.replace(/^[+-]/, '');
  const date = activity.activityDate.slice(0, 10);
  if (activity.status !== 'POSTED' || activity.accountId !== accountId || activity.currency !== currency ||
      activity.transferLinkStatus === 'linked' || !Number.isFinite(activity.netAmount) ||
      !amount || !positiveDecimal.test(amount) || !validDate(date) || decimalUnits(amount) === 0n) return null;
  const text = [...new Set([activity.payee?.name, activity.importedPayee, activity.description].filter(Boolean))].join(' · ');
  return { id: activity.id, date, text, amount: canonicalDecimal(amount) };
}

export function postedCredit(activity: CashActivity, accountId: string, currency: string): Credit | null {
  const type = activity.activityTypeOverride || activity.activityType;
  if (type !== 'CREDIT' || activity.netAmount <= 0 || postedAnnualFee(activity, accountId, currency)) return null;
  const base = postedAmount(activity, accountId, currency);
  return base && { ...base, memo: activity.description?.trim(), refund: /refund/i.test(activity.subtype ?? '') };
}

export function postedAnnualFee(activity: CashActivity, accountId: string, currency: string): AnnualFee | null {
  const type = activity.activityTypeOverride || activity.activityType;
  const charge = (type === 'FEE' || type === 'WITHDRAWAL') && activity.netAmount < 0;
  const refund = type === 'CREDIT' && activity.netAmount > 0;
  if ((!charge && !refund) ||
      !/\bannual[\s_-]+(?:(?:card|cardmember|membership)[\s_-]+)?fee\b/i.test(activity.description ?? '')) return null;
  const base = postedAmount(activity, accountId, currency);
  return base && { ...base, refund };
}

export type SpendingSearch = (request: CashActivitySearchRequest) => Promise<CashActivitySearchResponse>;

export function scanRange(windows: Window[], year: string) {
  return {
    start: [`${year}-01-01`, ...windows.map((window) => window.start)].sort()[0],
    end: [`${year}-12-31`, ...windows.map((window) => window.end)].sort().at(-1) ?? `${year}-12-31`,
  };
}

export async function readActivityPages(search: SpendingSearch, request: CashActivitySearchRequest) {
  const rows = new Map<string, CashActivity>();
  let expected: number | undefined;
  for (let offset = 0; offset < 20_000;) {
    const page = await search({ ...request, limit: 100, offset, sortBy: 'date', sortDir: 'desc' });
    if ((expected !== undefined && expected !== page.totalCount) || page.items.some(({ id }) => rows.has(id))) {
      throw new Error('Card activity changed during the scan. Refresh account activity again.');
    }
    expected = page.totalCount;
    for (const row of page.items) rows.set(row.id, row);
    offset += page.items.length;
    if (offset >= expected) return [...rows.values()];
    if (!page.items.length) break;
  }
  throw new Error('The selected dates returned too many activities to scan completely.');
}

export async function readCardActivity(search: SpendingSearch, accountId: string, currency: string, start: string, end: string) {
  const scope = { accountIds: [accountId], startDate: `${start}T00:00:00Z`, endDate: `${end}T23:59:59.999Z` };
  const [creditsAndFees, withdrawals] = await Promise.all([
    readActivityPages(search, { ...scope, activityTypes: ['CREDIT', 'FEE'] }),
    readActivityPages(search, { ...scope, activityTypes: ['WITHDRAWAL'], search: 'fee' }),
  ]);
  const credits = creditsAndFees.flatMap((activity) => postedCredit(activity, accountId, currency) ?? []);
  const fees = [...creditsAndFees, ...withdrawals].flatMap((activity) => postedAnnualFee(activity, accountId, currency) ?? []);
  return { credits, fees };
}

function statementText(input: string) {
  return input.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function matchTerms(benefit: Benefit) {
  return benefit.match.split('|').map(statementText).filter(Boolean);
}

function termsMatch(benefit: Benefit, text: string) {
  const normalized = statementText(text);
  return matchTerms(benefit).some((term) => normalized.includes(term));
}

function automaticCredit(benefit: Benefit, credit: Credit) {
  const memo = statementText(credit.memo ?? '');
  if (!benefit.preset || !memo || credit.refund ||
      (benefit.multiYear && decimalUnits(credit.amount) > creditCap(benefit, memo)) || /\b(refund|return|reversal|reversed)\b/.test(memo)) return false;
  const padded = ` ${memo} `;
  return matchTerms(benefit).some((term) => /\b(credit|reimbursement)\b/.test(term)
    ? padded.includes(` ${term} `)
    : ['credit', 'statement credit', 'fee credit', 'application fee credit',
      'reimbursement', 'fee reimbursement', 'application fee reimbursement']
      .some((suffix) => padded.includes(` ${term} ${suffix} `)));
}

function creditCap(benefit: Benefit, text: string) {
  const tsa = benefit.tsaCap;
  return decimalUnits(tsa && /\btsa pre ?check\b/.test(statementText(text)) ? tsa : benefit.cap);
}

function availableAmount(window: Window, used: Map<string, bigint>, amount: bigint, text: string) {
  if (window.benefit.multiYear) {
    const cap = creditCap(window.benefit, text);
    return amount > cap ? cap : amount;
  }
  if (window.benefit.estimatedWindow) return amount;
  const remaining = decimalUnits(window.benefit.cap) - (used.get(window.key) ?? 0n);
  return remaining < amount ? remaining : amount;
}

export function reviewCredits(card: Card, credits: Credit[], windows: Window[], year: string) {
  const used = new Map<string, bigint>();
  const counted = new Map<string, bigint>();
  const rows: ReviewedCredit[] = [];
  const byKey = new Map(windows.map((window) => [window.key, window]));
  const benefitById = new Map(card.benefits.map((benefit) => [benefit.id, benefit]));
  const sorted = [...credits].sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  for (const credit of sorted) {
    const decision = decisionFor(card, credit.id);
    if (decision?.kind !== 'confirmed' || decision.sourceAmount !== credit.amount || decision.date !== credit.date) continue;
    const benefit = benefitById.get(decision.benefitId);
    const window = benefit && benefitWindow(benefit, credit.date);
    if (!window || !byKey.has(window.key)) continue;
    const usedBefore = used.get(window.key) ?? 0n;
    const approved = decimalUnits(decision.amount);
    const posted = decimalUnits(credit.amount);
    const amount = availableAmount(window, used, approved < posted ? approved : posted, credit.memo || credit.text);
    used.set(window.key, usedBefore + amount);
    counted.set(credit.id, amount);
  }
  const matches = sorted.map((credit) => ({
    credit,
    options: card.benefits.flatMap((benefit) => {
      const window = benefitWindow(benefit, credit.date);
      return window && byKey.has(window.key) && termsMatch(benefit, credit.text) ? [window] : [];
    }),
  }));
  const automatic = new Map<string, string>();
  for (const { credit, options } of matches) {
    if (decisionFor(card, credit.id) || options.length !== 1 || !automaticCredit(options[0].benefit, credit)) continue;
    const window = options[0];
    const amount = availableAmount(window, used, decimalUnits(credit.amount), credit.memo || credit.text);
    if (amount <= 0n) continue;
    used.set(window.key, (used.get(window.key) ?? 0n) + amount);
    counted.set(credit.id, amount);
    automatic.set(credit.id, window.benefit.name);
  }
  for (const { credit, options } of matches) {
    const decision = decisionFor(card, credit.id);
    if (options.length || counted.has(credit.id) || (credit.date.startsWith(`${year}-`) && decision?.kind === 'confirmed')) {
      rows.push({ ...credit, options: options.map((window) => ({
        window, available: availableAmount(window, used, decimalUnits(credit.amount), credit.memo || credit.text),
      })), decision, counted: counted.get(credit.id) ?? 0n, automatic: automatic.get(credit.id) });
    }
  }
  const missing = Object.entries(card.decisions).filter(([id, decision]) => decision.kind === 'confirmed' &&
    decision.date.startsWith(`${year}-`) && !counted.has(id) && !rows.some((row) => row.id === id));
  const total = rows.reduce((sum, credit) => credit.date.startsWith(`${year}-`) ? sum + credit.counted : sum, 0n);
  return { rows, missing, used, total };
}

export function confirmCredit(card: Card, credit: Credit, benefitId: string, credits: Credit[], windows: Window[], year: string) {
  if (decisionFor(card, credit.id)) throw new Error('This credit has already been reviewed.');
  const reviewed = reviewCredits(card, credits, windows, year).rows.find((row) => row.id === credit.id);
  const allocation = reviewed?.options.find(({ window }) => window.benefit.id === benefitId);
  if (!allocation || allocation.available <= 0n) throw new Error('This benefit window has no remaining credit to confirm.');
  const digits = allocation.available.toString().padStart(11, '0');
  const amount = canonicalDecimal(`${digits.slice(0, -10)}.${digits.slice(-10)}`);
  return { kind: 'confirmed', benefitId, date: credit.date, sourceAmount: credit.amount, amount } as const;
}
