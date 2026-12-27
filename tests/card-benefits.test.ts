import assert from 'node:assert/strict';
import { test } from 'node:test';
import { programs } from '../src/catalog.ts';
import { withProgramBenefits } from '../src/presets.ts';
import { decimalUnits } from '../shared/addon-values.ts';
import { benefitSchema, benefitWindow, confirmCredit, postedAnnualFee, postedCredit, readCard, readCardActivity, reportWindows, reviewCredits, scanRange } from '../src/benefits.ts';

type CashActivity = Parameters<typeof postedCredit>[0];

function activity(overrides: Partial<CashActivity> = {}): CashActivity {
  return {
    id: 'statement-credit-a', accountId: 'demo-card', activityType: 'CREDIT', status: 'POSTED',
    activityDate: '2025-05-15T05:00:00Z', amount: '125.00', currency: 'USD', netAmount: 125,
    description: 'DEMO DINING CREDIT', isUserModified: false, needsReview: false, createdAt: '', updatedAt: '',
    cashFlowBucket: 'spending', assignments: [], splits: [], ...overrides,
  };
}
const benefit = benefitSchema.parse({
  id: 'dining', name: 'Dining', match: 'DINING CREDIT', cap: '250.00',
  cadence: 'yearly', startsOn: '2025-01-01', endsOn: null,
});

test('only same-card posted credits count, and exact amounts come from Wealthfolio activity fields', () => {
  const credit = postedCredit(activity({ amount: '125.0000000001' }), 'demo-card', 'USD');
  assert.equal(credit?.amount, '125.0000000001');
  for (const overrides of [
    { status: 'PENDING' }, { status: 'VOID' }, { status: 'DRAFT' }, { currency: 'EUR' },
    { accountId: 'different-card' }, { activityType: 'WITHDRAWAL' }, { netAmount: -125 }, { amount: null },
  ] satisfies Partial<CashActivity>[]) assert.equal(postedCredit(activity(overrides), 'demo-card', 'USD'), null);
});

test('card windows cover calendar transitions, anniversary leap day, and limited one-time benefits', () => {
  const halfYear = { ...benefit, cadence: 'half-year' as const };
  assert.equal(benefitWindow(halfYear, '2025-06-30')?.end, '2025-06-30');
  assert.equal(benefitWindow(halfYear, '2025-07-01')?.start, '2025-07-01');
  assert.equal(benefitWindow(halfYear, '2026-01-01')?.end, '2026-06-30');
  const anniversary = { ...benefit, cadence: 'anniversary' as const, startsOn: '2024-02-29' };
  assert.equal(benefitWindow(anniversary, '2025-02-27')?.end, '2025-02-27');
  assert.equal(benefitWindow(anniversary, '2025-02-28')?.start, '2025-02-28');
  assert.equal(benefitWindow(anniversary, '2028-02-29')?.start, '2028-02-29');
  assert.equal(reportWindows([anniversary], '2025').length, 2);
  const once = { ...benefit, cadence: 'once' as const, startsOn: '2025-02-14', endsOn: '2025-02-18' };
  assert.deepEqual(reportWindows([once], '2025').map(({ start, end }) => [start, end]), [['2025-02-14', '2025-02-18']]);
  const endsEarly = { ...benefit, startsOn: '2025-03-03', endsOn: '2025-03-09', cadence: 'monthly' as const };
  assert.equal(reportWindows([endsEarly], '2025')[0].end, '2025-03-09');
});

test('review counts two identical posted credits once each and excludes a voided confirmation', () => {
  const card = readCard(null);
  card.benefits = [benefit, { ...benefit, id: 'overlap', name: 'Other dining credit', cap: '300' }];
  const credits = [
    postedCredit(activity(), 'demo-card', 'USD')!,
    postedCredit(activity({ id: 'statement-credit-b' }), 'demo-card', 'USD')!,
  ];
  const windows = reportWindows(card.benefits, '2025');
  assert.equal(reviewCredits(card, credits, windows, '2025').total, 0n);
  for (const credit of credits) {
    card.decisions[credit.id] = confirmCredit(card, credit, benefit.id, credits, windows, '2025');
  }
  assert.throws(() => confirmCredit(card, credits[0], 'overlap', credits, windows, '2025'), /already been reviewed/);
  const summary = reviewCredits(readCard(JSON.stringify(card)), credits, windows, '2025');
  assert.equal(summary.used.get(windows.find((item) => item.benefit.id === benefit.id)!.key), decimalUnits('250'));
  assert.equal(decimalUnits('400') - summary.total, decimalUnits('150'));
  const afterVoid = reviewCredits(card, credits.slice(1), windows, '2025');
  assert.equal(afterVoid.total, decimalUnits('125'));
  assert.equal(afterVoid.missing.length, 1);
  assert.equal(reviewCredits(card, [{ ...credits[0], amount: '1' }], windows, '2025').total, 0n);
});

test('review caps a large credit and keeps annual totals within the selected year', () => {
  const card = readCard(null);
  const annual = { ...benefit, cadence: 'anniversary' as const, startsOn: '2025-07-15', cap: '50.55' };
  card.benefits = [annual];
  const windows = reportWindows(card.benefits, '2026');
  const credit = postedCredit(activity({ activityDate: '2025-10-15T05:00:00Z' }), 'demo-card', 'USD')!;
  const decision = confirmCredit(card, credit, annual.id, [credit], windows, '2026');
  card.decisions[credit.id] = decision;
  const summary = reviewCredits(card, [credit], windows, '2026');
  assert.equal(decision.amount, '50.55');
  assert.equal(summary.used.get(windows[0].key), decimalUnits('50.55'));
  assert.equal(summary.total, 0n);
});

test('credit queries use only the selected card and paginate across the full benefit window', async () => {
  const windows = reportWindows([{ ...benefit, cadence: 'anniversary', startsOn: '2024-09-15' }], '2025');
  const seen: number[] = [];
  const range = scanRange(windows, '2025');
  const results = await readCardActivity(async (request) => {
    assert.deepEqual(request.accountIds, ['demo-card']);
    assert.equal(request.startDate, '2024-09-15T00:00:00Z');
    assert.equal(request.endDate, '2026-09-14T23:59:59.999Z');
    if (request.search) return { items: [], totalCount: 0 };
    seen.push(request.offset!);
    return { items: [activity({ id: `demo-${request.offset}` })], totalCount: 2 };
  }, 'demo-card', 'USD', range.start, range.end);
  assert.deepEqual(seen, [0, 1]);
  assert.equal(results.credits.length, 2);
});

test('annual fee detection uses posted issuer descriptions, signs, and exact amounts', () => {
  const charge = activity({ activityType: 'FEE', description: 'ANNUAL MEMBERSHIP FEE', netAmount: -400, amount: '400.01' });
  assert.equal(postedAnnualFee(charge, 'demo-card', 'USD')?.amount, '400.01');
  const refund = activity({ description: 'ANNUAL FEE REFUND', netAmount: 25, amount: '25' });
  assert.equal(postedAnnualFee(refund, 'demo-card', 'USD')?.refund, true);
  assert.equal(postedCredit(refund, 'demo-card', 'USD'), null);
  assert.equal(postedAnnualFee({ ...charge, description: 'LATE FEE' }, 'demo-card', 'USD'), null);
  assert.equal(postedAnnualFee({ ...charge, status: 'PENDING' }, 'demo-card', 'USD'), null);
});

test('catalog benefits load without a save and only unambiguous issuer credits count automatically', () => {
  const product = programs.find(({ id }) => id === 'chase-reserve');
  const stored = readCard(null);
  const loaded = withProgramBenefits(stored, product, 'USD');
  assert.equal(stored.benefits.length, 0);
  assert.equal(loaded.benefits.length, 4);
  assert.equal(loaded.benefits[0].estimatedWindow, true);
  const year = '2026';
  const scan = (id: string, description: string, amount: string, subtype?: string) => postedCredit(
    activity({ id, description, amount, subtype, activityDate: '2026-05-15T05:00:00Z' }), 'demo-card', 'USD')!;
  const credits = [
    scan('demo-a', 'CHASE TRAVEL CREDIT', '25.35'),
    scan('demo-b', 'THE EDIT REFUND', '40', 'REFUND'),
    scan('demo-c', 'THE EDIT', '65'),
  ];
  const windows = reportWindows(loaded.benefits, year);
  const result = reviewCredits(loaded, credits, windows, year);
  assert.equal(result.total, decimalUnits('25.35'));
  assert.equal(result.rows[0].automatic, 'Travel credit');
  assert.equal(result.rows[1].automatic, undefined);
  assert.equal(result.rows[2].automatic, undefined);
  loaded.decisions['demo-a'] = { kind: 'dismissed' };
  assert.equal(reviewCredits(loaded, credits, windows, year).total, 0n);
});

test('trusted traveler reimbursement needs a posted credit and uses the issuer cap without an annual reset', () => {
  const program = programs.find(({ id }) => id === 'chase-reserve');
  const card = withProgramBenefits(readCard(null), program, 'USD');
  const source = activity({ activityDate: '2026-04-01T12:00:00Z', amount: '120', netAmount: 120, description: 'GLOBAL ENTRY FEE CREDIT' });
  assert.equal(postedCredit({ ...source, activityType: 'WITHDRAWAL', netAmount: -120 }, 'demo-card', 'USD'), null);
  const credit = postedCredit(source, 'demo-card', 'USD')!;
  const review = reviewCredits(card, [credit], reportWindows(card.benefits, '2026'), '2026');
  assert.equal(review.total, decimalUnits('120'));
  assert.equal(review.rows[0].automatic, 'Global Entry / TSA PreCheck');
  assert.equal(card.benefits.find(({ multiYear }) => multiYear)?.estimatedWindow, true);
});

test('TSA PreCheck uses the same travel reimbursement and respects an issuer-specific cap', () => {
  const product = programs.find(({ id }) => id === 'amex-platinum')!;
  const card = withProgramBenefits(readCard(null), product, 'USD');
  const fee = activity({
    activityDate: '2026-04-01T12:00:00Z', amount: '85', netAmount: 85, description: 'TSA PRECHECK APPLICATION FEE CREDIT',
  });
  const credit = postedCredit(fee, 'demo-card', 'USD')!;
  const windows = reportWindows(card.benefits, '2026');
  const review = reviewCredits(card, [credit], windows, '2026');
  assert.equal(review.total, decimalUnits('85'));
  assert.equal(review.rows[0].automatic, 'Global Entry / TSA PreCheck');
  assert.equal(card.benefits.filter(({ multiYear }) => multiYear).length, 1);
  const unusual = postedCredit({ ...fee, netAmount: 120, amount: '120' }, 'demo-card', 'USD')!;
  const uncertain = reviewCredits(card, [unusual], windows, '2026');
  assert.equal(uncertain.total, 0n);
  assert.equal(uncertain.rows[0].options[0].available, decimalUnits('85'));
});

test('one card anniversary sets all anniversary windows while calendar periods and overrides stay separate', () => {
  const program = programs.find(({ id }) => id === 'chase-reserve')!;
  const stored = readCard(JSON.stringify({ ...readCard(null), anniversaryAnchor: '2000-02-29' }));
  const { benefits } = withProgramBenefits(stored, program, 'USD');
  const travel = benefits.find(({ name }) => name === 'Travel credit')!;
  const dining = benefits.find(({ name }) => name === 'Exclusive Tables dining credit')!;
  assert.equal(travel.estimatedWindow, false);
  assert.equal(benefitWindow(travel, '2027-04-10')?.start, '2027-02-28');
  assert.equal(benefitWindow(dining, '2027-04-10')?.start, '2027-01-01');

  const override = { ...travel, anniversaryAnchor: '2026-04-02' };
  const visible = withProgramBenefits({ ...stored, benefits: [override] }, program, 'USD');
  assert.equal(visible.benefits.find(({ id }) => id === travel.id)?.anniversaryAnchor, '2026-04-02');
});
