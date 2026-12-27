import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  eligibleSpend, earnedByProgram, estimateEarned, formatEarnRate, pointsCashValue, readEarnings, recordedBalances, redemptionRange, roundToHundredth, valuationRates,
} from '../src/reward-estimates.ts';
import { readCard } from '../src/benefits.ts';
import { programs } from '../src/catalog.ts';
import { rates } from '../src/earn-rates.ts';
import { changeEarnRules, earnCardKey, earnOverrideKey, readWallet, saveEarnRule, setEarnOverride, startReward } from '../src/rewards.ts';
import { decimalUnits } from '../shared/addon-values.ts';

type Account = Parameters<typeof readEarnings>[0][number];
type CashActivity = Parameters<typeof eligibleSpend>[0];

const card: Account = {
  id: 'demo', name: 'Chase Sapphire Reserve', accountType: 'CREDIT_CARD', currency: 'USD',
  isActive: true, isArchived: false, isDefault: false, trackingMode: 'TRANSACTIONS', createdAt: new Date(), updatedAt: new Date(),
};

function purchase(overrides: Partial<CashActivity> = {}): CashActivity {
  return {
    id: 'demo-row', accountId: 'demo', activityType: 'WITHDRAWAL', status: 'POSTED',
    activityDate: '2026-02-01T09:00:00Z', amount: '125.30', currency: 'USD', netAmount: -125.30,
    description: 'DEMO GROCERY', isUserModified: false, needsReview: false, createdAt: '', updatedAt: '',
    cashFlowBucket: 'spending', assignments: [], splits: [], ...overrides,
  };
}

test('eligible spending excludes fees, card payments, pending and out-of-currency rows', () => {
  assert.equal(eligibleSpend(purchase(), 'USD'), decimalUnits('125.30'));
  for (const changes of [
    { cashFlowBucket: 'neutral' }, { status: 'PENDING' }, { currency: 'EUR' }, { description: 'ANNUAL MEMBERSHIP FEE' },
    { description: 'AUTOPAY PAYMENT RECEIVED' }, { activityType: 'TRANSFER_OUT' },
    { activityType: 'CREDIT', netAmount: 125.30, description: 'DINING CREDIT' },
  ] satisfies Partial<CashActivity>[]) assert.equal(eligibleSpend(purchase(changes), 'USD'), 0n);
  assert.equal(eligibleSpend(purchase({ activityType: 'CREDIT', netAmount: 125.30, description: 'DEMO MERCHANT REFUND' }), 'USD'), -decimalUnits('125.30'));
});

test('estimation scans only enrolled supported cards, excludes charges and nets identifiable returns', async () => {
  const accounts = [card, { ...card, id: 'not-enrolled' }, { ...card, id: 'unsupported', name: 'Unknown Bank Card' }];
  const results = await readEarnings(accounts, ['demo', 'unsupported'], async (request) => {
    assert.deepEqual(request.accountIds, ['demo']);
    assert.equal(request.startDate, '2026-01-01T00:00:00Z');
    assert.equal(request.endDate, '2026-05-10T23:59:59.999Z');
    return { totalCount: 2, items: [
      purchase(),
      purchase({ id: 'demo-refund', activityType: 'CREDIT', amount: '25.05', netAmount: 25.05, description: 'DEMO MERCHANT REFUND' }),
    ] };
  }, async () => null, '2026-05-10');
  assert.equal(results.excluded, 2);
  const [estimate] = estimateEarned(results.cards, results.entries);
  assert.equal(estimate.earned, decimalUnits('100.25'));
  assert.equal(roundToHundredth(pointsCashValue(estimate.earned, '1.25')), decimalUnits('1.25'));
});

test('reward transaction labels use synced text, legacy notes, and truthful fallbacks', async () => {
  const assignments = [{
    id: 'demo-category', activityId: 'demo-category-row', taxonomyId: 'spending_categories',
    categoryId: 'cat_food_restaurants', weight: 1, source: 'manual', createdAt: '', updatedAt: '',
  }];
  const rows = [
    purchase({ id: 'payee', payee: { id: 'demo-payee', name: ' Demo Cafe ' }, importedPayee: 'Imported cafe', notes: 'A note' }),
    purchase({ id: 'imported', importedPayee: ' Imported store ', notes: 'A note' }),
    purchase({ id: 'statement', description: ' Statement store ', notes: 'A note' }),
    purchase({ id: 'notes', description: '   ', notes: ' CHASE TRAVEL in a legacy note ' }),
    purchase({ id: 'demo-category-row', description: null, assignments }),
    purchase({ id: 'blank', description: null }),
    purchase({ id: 'refund', activityType: 'CREDIT', subtype: 'REFUND', description: null, netAmount: 125.30 }),
  ];
  const { cards, entries } = await readEarnings([card], ['demo'],
    async () => ({ totalCount: rows.length, items: rows }), async () => null, '2026-05-10');
  const [estimate] = estimateEarned(cards, entries, {}, new Map([['cat_food_restaurants', 'Food & Dining / Restaurants']]));
  assert.deepEqual(estimate.transactions.map(({ label, hasTransactionText, automatic }) => [label, hasTransactionText, automatic]), [
    ['Demo Cafe', true, '1'],
    ['Imported store', true, '1'],
    ['Statement store', true, '1'],
    ['CHASE TRAVEL in a legacy note', true, '1'],
    ['Restaurants · Purchase', false, '3'],
    ['Card purchase', false, '1'],
    ['Card refund', false, '1'],
  ]);
});

test('Sapphire Reserve uses direct travel, portal, dining, and fallback rates without stacking', async () => {
  const dining: CashActivity['assignments'] = [{
    id: 'demo-dining-assignment', activityId: 'demo-dining', taxonomyId: 'spending_categories',
    categoryId: 'cat_food_restaurants', weight: 1, source: 'manual', createdAt: '', updatedAt: '',
  }];
  const rows = [
    purchase({ id: 'demo-portal', description: 'CHASE TRAVEL #5678', importedPayee: 'Delta Air Lines', amount: '100', netAmount: -100 }),
    purchase({ id: 'demo-dining', description: 'DEMO RESTAURANT', amount: '80', netAmount: -80, assignments: dining }),
    purchase({ id: 'demo-refund', description: 'DEMO RESTAURANT REFUND', amount: '10', netAmount: 10, activityType: 'CREDIT', assignments: dining }),
    purchase({ id: 'demo-base', description: 'DEMO GROCERY', amount: '35', netAmount: -35 }),
    purchase({ id: 'demo-airline', importedPayee: 'Delta Air Lines', amount: '100', netAmount: -100 }),
    purchase({ id: 'demo-hotel', description: 'Hilton Booking 1000', amount: '100', netAmount: -100 }),
    purchase({ id: 'demo-ota', importedPayee: 'Hilton', description: 'Expedia Group', amount: '25', netAmount: -25 }),
    purchase({ id: 'demo-agency', description: 'FROSCH BY CHASE TRAVEL', amount: '50', netAmount: -50 }),
  ];
  const result = await readEarnings([card], ['demo'], async () => ({ totalCount: rows.length, items: rows }), async () => null, '2026-05-10');
  const [estimate] = estimateEarned(result.cards, result.entries);
  assert.equal(estimate.earned, decimalUnits('1920'));
  assert.deepEqual(estimate.breakdown.map(({ category, perDollar, spend }) => [category, perDollar, spend]), [
    ['chase-travel', '8', decimalUnits('100')],
    ['chase-direct-travel', '4', decimalUnits('200')],
    ['dining', '3', decimalUnits('70')],
    ['other', '1', decimalUnits('110')],
  ]);
  assert.deepEqual(earnedByProgram([estimate, { ...estimate, account: { ...card, id: 'another' } }])
    .map(({ pool, amount }) => [pool, amount]), [['Chase Ultimate Rewards', decimalUnits('3840')]]);
});

test('saved points and cash keep their units and use a separate redemption range', () => {
  const rewards = [
    startReward({ name: 'Demo Points', units: 'points', balance: '7000', currency: null, date: '2026-01-01' }, 'one'),
    startReward({ name: 'Demo Cash', units: 'cash', balance: '7.50', currency: 'CAD', date: '2026-01-01' }, 'two'),
  ];
  const results = recordedBalances(rewards);
  assert.deepEqual(results.map(({ amount, unit, currency }) => [amount, unit, currency]), [
    [decimalUnits('7000'), 'points', 'USD'], [decimalUnits('7.50'), 'cash', 'CAD'],
  ]);
  assert.equal(redemptionRange(results[0].amount, { cashOut: '1', pointsUse: '1.25' }), 'USD 70.00–87.50');
  assert.deepEqual(valuationRates({ version: 1, rewards: [], perks: [], centsPerPoint: '1.25' }), {
    cashOut: '1', pointsUse: '1.25',
  });
});

test('overrides affect only the selected posted transaction and can be restored after reload', async () => {
  const rows = [
    purchase({ id: 'hotel', description: 'DEMO HOTEL', amount: '200', netAmount: -200 }),
    purchase({ id: 'similar', description: 'DEMO HOTEL', amount: '200', netAmount: -200 }),
    purchase({ id: 'pending', status: 'PENDING', amount: '200', netAmount: -200 }),
  ];
  const { cards, entries } = await readEarnings([card], ['demo'],
    async () => ({ totalCount: rows.length, items: rows }), async () => null, '2026-05-10');
  const key = earnOverrideKey('demo', 'chase-reserve', 'hotel');
  let wallet = setEarnOverride(readWallet(null), key, '4', 'points');
  wallet = setEarnOverride(wallet, earnOverrideKey('demo', 'chase-reserve', 'pending'), '4', 'points');
  wallet = setEarnOverride(wallet, earnOverrideKey('another-card', 'chase-reserve', 'similar'), '4', 'points');
  wallet = setEarnOverride(wallet, earnOverrideKey('demo', 'chase-preferred', 'similar'), '4', 'points');
  const restored = readWallet(JSON.stringify(wallet));
  const [estimate] = estimateEarned(cards, entries, restored);
  assert.equal(estimate.earned, decimalUnits('1000'));
  assert.deepEqual(estimate.transactions.map(({ id, automatic, override }) => [id, automatic, override]), [
    ['hotel', '1', '4'], ['similar', '1', undefined],
  ]);
  assert.equal(estimateEarned(cards, entries, setEarnOverride(restored, key, null, 'points'))[0].earned, decimalUnits('400'));
  assert.equal(estimateEarned(cards, entries, setEarnOverride(restored, key, '0', 'points'))[0].earned, decimalUnits('200'));
  assert.throws(() => setEarnOverride(wallet, key, '-4', 'points'), /Enter a rate/);
  assert.throws(() => setEarnOverride(wallet, key, '101', 'points'), /Enter a rate/);
});

test('catalog cards have base rates and use recognized category, merchant, or portal rules', async () => {
  assert.deepEqual(programs.map(({ id }) => id).sort(), Object.keys(rates).sort());
  const cases = [
    ['amex-gold', 'DEMO SUPERMARKET', 'cat_groceries', '4'],
    ['amex-gold', 'United Airlines 123', 'cat_travel', '3'],
    ['amex-platinum', 'United Airlines 123', 'cat_travel', '5'],
    ['amex-business-platinum', 'United Airlines 123', 'cat_travel', '1'],
    ['capital-one-savor', 'DEMO RESTAURANT', 'cat_food_restaurants', '0.03'],
    ['bofa-premium', 'DEMO TRAVEL', 'cat_travel', '2'],
    ['robinhood-gold', 'ROBINHOOD TRAVEL', 'cat_travel', '3'],
    ['capital-one-venture-x', 'CAPITAL ONE TRAVEL - DEMO HOTEL', 'cat_travel', '10'],
    ['capital-one-venture', 'CAPITAL ONE TRAVEL - DEMO FLIGHT', 'cat_travel', '2'],
    ['capital-one-venture', 'CAPITAL ONE TRAVEL - ACTIVITIES', 'cat_travel', '5'],
    ['citi-strata-premier', 'CITI TRAVEL CAR RENTAL', 'cat_travel', '10'],
    ['apple-card', 'APPLE.COM/BILL', '', '0.03'],
    ['apple-card', 'UBER EATS APPLE PAY', '', '0.03'],
    ['apple-card', 'UBER EATS', '', '0.01'],
    ['apple-card', 'DEMO SHOP', '', '0.01'],
    ['wells-autograph-journey', 'DEMO AIRLINES', 'cat_travel', '4'],
    ['wells-autograph-journey', 'EXPEDIA HOTEL', 'cat_travel', '3'],
    ['chase-prime-visa', 'AMAZON PAY transaction', '', '1'],
    ['chase-reserve', 'DELTA DENTAL', '', '1'],
    ['bilt-obsidian', 'DEMO RENT', 'cat_housing_rent', '0'],
    ['bilt-obsidian', 'DEMO RESTAURANT', 'cat_food_restaurants', '1'],
    ['barclays-jetblue-plus', 'JETBLUE AIRWAYS', '', '6'],
  ];
  for (const [programId, description, categoryId, expected] of cases) {
    const assignment = { id: 'demo-category', activityId: 'demo-row', taxonomyId: 'spending_categories',
      categoryId, weight: 1, source: 'manual', createdAt: '', updatedAt: '' };
    const item = purchase({ description, assignments: categoryId ? [assignment] : [] });
    const { cards, entries } = await readEarnings([card], ['demo'], async () => ({ totalCount: 1, items: [item] }),
      async () => JSON.stringify({ ...readCard(null), programId }), '2026-05-10');
    assert.equal(estimateEarned(cards, entries)[0].transactions[0].automatic, expected, programId);
  }

  const wallet = setEarnOverride(readWallet(null), 'demo-key', '2.75', 'cash');
  const [perDollar] = Object.values(wallet.earnOverrides ?? {});
  assert.equal(perDollar, '0.0275');
  assert.equal(formatEarnRate(perDollar, 'cash'), '2.75%');
});

test('Sapphire Preferred applies the new gas rate from the issuer effective date', async () => {
  const assignments = [{
    id: 'demo-fuel', activityId: 'demo-row', taxonomyId: 'spending_categories',
    categoryId: 'cat_transport_gas', weight: 1, source: 'manual', createdAt: '', updatedAt: '',
  }];
  const items = [
    purchase({ id: 'before', activityDate: '2026-06-14T12:00:00Z', assignments }),
    purchase({ id: 'after', activityDate: '2026-06-15T12:00:00Z', assignments }),
  ];
  const { cards, entries } = await readEarnings([{ ...card, name: 'Chase Sapphire Preferred' }], ['demo'],
    async () => ({ totalCount: items.length, items }), async () => null, '2026-12-27');
  assert.deepEqual(estimateEarned(cards, entries)[0].transactions.map(({ automatic }) => automatic), ['1', '3']);
});

test('reusable rules match on one account and program with explicit precedence and category descendants', async () => {
  const account = { ...card, id: 'demo-bofa', name: 'BofA Customized Cash Rewards' };
  const anotherCard = { ...account, id: 'another-bofa' };
  const categories = new Map([
    ['cat_food', 'Food & Dining'], ['cat_food_restaurants', 'Food & Dining / Restaurants'], ['cat_groceries', 'Groceries'],
  ]);
  const assigned = [{
    id: 'demo-restaurant', activityId: 'demo-row', taxonomyId: 'spending_categories',
    categoryId: 'cat_food_restaurants', weight: 1, source: 'manual', createdAt: '', updatedAt: '',
  }];
  const mixed = ['cat_food_restaurants', 'cat_groceries'].map((categoryId) => ({
    ...assigned[0], id: categoryId, categoryId, amount: '50', sortOrder: 0, note: null,
  }));
  const base = { accountId: account.id, amount: '100', netAmount: -100, assignments: assigned };
  const rows = [
    purchase({ ...base, id: 'dining', description: 'DEMO CAFE #25', importedPayee: 'Demo Café' }),
    purchase({ ...base, id: 'second', description: 'DEMO CAFE #26', importedPayee: 'Demo Café' }),
    purchase({ ...base, id: 'other-dining' }),
    purchase({ ...base, id: 'mixed', splits: mixed }),
    purchase({ ...base, id: 'unrelated', accountId: anotherCard.id, importedPayee: 'Demo Café' }),
    purchase({ ...base, id: 'pending', status: 'PENDING', importedPayee: 'Demo Café' }),
  ];
  const { cards, entries } = await readEarnings([account, anotherCard], [account.id, anotherCard.id],
    async () => ({ totalCount: rows.length, items: rows }), async () => null, '2026-05-10');
  const key = earnCardKey(account.id, 'bofa-customized');
  const category = { id: 'food', kind: 'category', target: 'cat_food', label: 'Food & Dining' } as const;
  const merchant = { id: 'merchant', kind: 'merchant', target: 'DEMO Café', label: 'Demo Café' } as const;
  let wallet = saveEarnRule(readWallet(null), key, category, '3', 'cash');
  wallet = saveEarnRule(wallet, key, merchant, '4', 'cash');
  wallet = saveEarnRule(wallet, key, { id: 'statement', kind: 'statement', target: 'cafe #26', label: 'cafe #26' }, '5', 'cash');
  wallet = setEarnOverride(wallet, earnOverrideKey(account.id, 'bofa-customized', 'second'), '6', 'cash');
  const restored = readWallet(JSON.stringify(wallet));
  const [estimate, other] = estimateEarned(cards, entries, restored, categories);
  assert.deepEqual(estimate.transactions.map(({ id, earned, rule }) => [id, earned, rule?.id]), [
    ['dining', decimalUnits('4'), 'merchant'], ['second', decimalUnits('6'), 'statement'],
    ['other-dining', decimalUnits('3'), 'food'], ['mixed', decimalUnits('1'), undefined],
  ]);
  assert.equal(other.earned, decimalUnits('1'));
  const anotherProgram = cards.map((item) => ({ ...item, programId: 'bofa-unlimited' }));
  assert.equal(estimateEarned(anotherProgram, entries, restored, categories)[0].earned, decimalUnits('4'));

  const removed = changeEarnRules(restored, key, (rules) => rules.filter(({ id }) => id !== 'merchant'));
  assert.equal(estimateEarned(cards, entries, removed, categories)[0].transactions[0].earned, decimalUnits('3'));
  const updated = saveEarnRule(removed, key, category, '2.5', 'cash');
  assert.equal(estimateEarned(cards, entries, updated, categories)[0].transactions[0].earned, decimalUnits('2.50'));
  assert.throws(() => saveEarnRule(wallet, key, { ...merchant, id: 'duplicate' }, '3', 'cash'), /already matches/);
});
