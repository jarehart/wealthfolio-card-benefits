import { useEffect, useMemo, useState } from 'react';
import type { Account, AddonContext, SpendCategory } from '@wealthfolio/addon-sdk';
import type { SaveRecords } from '../shared/balance-storage.tsx';
import { formatUnits, todayUtc } from '../shared/addon-values.ts';
import {
  earnedByProgram, estimateEarned, formatEarnings, formatEarnRate, readEarnings, recordedBalances, redemptionRange, valuationRates,
  type Earnings, type Valuation,
} from './reward-estimates.ts';
import { spendingCategoryPaths } from './earn-rules.ts';
import { earnLabels } from './earn-rates.ts';
import { EarnTransactions } from './earn-transactions.tsx';
import type { Wallet } from './rewards.ts';

type Api = AddonContext['api'];
type OverviewRow = ReturnType<typeof recordedBalances>[number] | ReturnType<typeof earnedByProgram>[number];

function RewardsAmounts({ rows, valuation }: { rows: OverviewRow[]; valuation: Valuation }) {
  return <ul className="reward-amounts">{rows.map((row) => <li key={row.id}>
    <strong>{formatEarnings(row.amount, row.unit, row.currency)}</strong>
    <span>{row.pool}</span>
    {'asOf' in row && row.asOf && <span className="muted">As of {row.asOf}</span>}
    {row.unit !== 'cash' && <span className="muted">Est. {redemptionRange(row.amount, valuation)}</span>}
  </li>)}</ul>;
}

export function RewardsOverview({ api, accounts, enrolled, wallet, details, revision, busy, save }: {
  api: Api; accounts: Account[] | null; enrolled: string[] | null;
  wallet: Wallet | undefined; details: boolean; revision: number; busy: boolean; save: SaveRecords<Wallet>;
}) {
  const [data, setData] = useState<Earnings | null>(null);
  const [failed, setFailed] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [spendingCategories, setSpendingCategories] = useState<SpendCategory[]>([]);
  const [categoriesFailed, setCategoriesFailed] = useState(false);
  const today = todayUtc();
  const year = today.slice(0, 4);
  useEffect(() => {
    if (!accounts || !enrolled) return;
    let active = true;
    setFailed(false);
    setData(null);
    readEarnings(accounts, enrolled, (request) => active
      ? api.spending.searchCashActivities(request) : Promise.reject(new Error('Scan stopped.')),
    (key) => api.storage.get(key), today)
      .then((result) => { if (active) setData(result); })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [accounts, api, enrolled, refresh, revision, today]);
  const hasRules = Boolean(wallet?.earnRules && Object.values(wallet.earnRules)
    .some((rules) => rules.some(({ kind }) => kind === 'category')));
  const needCategories = details || hasRules;
  useEffect(() => {
    if (!needCategories) return;
    let active = true;
    setCategoriesFailed(false);
    Promise.resolve().then(() => api.spending.getCategories('expense')).then((categories) => {
      if (active) setSpendingCategories(categories.sort((a, b) => a.path.localeCompare(b.path)));
    }).catch(() => {
      if (active) {
        setSpendingCategories([]);
        setCategoriesFailed(true);
      }
    });
    return () => { active = false; };
  }, [api, needCategories, refresh]);
  const valuation = valuationRates(wallet);
  const saved = recordedBalances(wallet?.rewards ?? []);
  const overrides = wallet?.earnOverrides;
  const rules = wallet?.earnRules;
  const categoryPaths = useMemo(() => spendingCategoryPaths(spendingCategories), [spendingCategories]);
  const allEstimates = useMemo(() => data ? estimateEarned(data.cards, data.entries, {
    earnOverrides: overrides, earnRules: rules,
  }, categoryPaths) : [], [data, overrides, rules, categoryPaths]);
  const estimates = allEstimates.filter(({ transactions }) => transactions.length > 0);
  const pending = Boolean(accounts && enrolled && !data && !failed);
  return <section className="panel rewards-overview" aria-label="Rewards overview">
    <div className="card-summary-heading">
      <h2>Rewards overview</h2>
      <button type="button" disabled={!accounts || enrolled === null || (!data && !failed)} onClick={() => setRefresh(refresh + 1)}>
        Refresh earned estimate
      </button>
    </div>
    <div className="reward-summary">
      <section aria-label="Saved rewards balances">
        <h3>Saved rewards balances</h3>
        {saved.length ? <RewardsAmounts rows={saved} valuation={valuation} /> : <p>{wallet
          ? 'Enter an issuer balance in Points & Perks.' : 'Checking…'}</p>}
      </section>
      <section aria-label={`Estimated rewards earned in ${year}`}>
        <h3>Estimated earned in {year}</h3>
        {estimates.length ? <RewardsAmounts rows={earnedByProgram(estimates)} valuation={valuation} />
          : <p>{failed ? 'Could not read card activity' : pending ? 'Checking…' : 'No eligible activity'}</p>}
      </section>
    </div>
    {categoriesFailed && (details || hasRules) &&
      <p className="muted">Could not load Wealthfolio Spending categories. Saved category rules can still match the exact category.</p>}
    {details && <>
      <p className="muted">Valuation assumptions per point or mile · {valuation.cashOut}¢ cash out · {valuation.pointsUse}¢ using points.</p>
      <p className="muted">Automatic rates use recognized merchants and Spending categories. Caps, activation, payment bonuses, and issuer-specific eligibility can change what you earn.</p>
      {Boolean(data?.excluded) && <p className="muted">{data?.excluded} active {data?.excluded === 1 ? 'card has' : 'cards have'} unavailable or unsupported earning data.</p>}
      {estimates.length > 0 && <div role="region" className="table" tabIndex={0} aria-label="Earned rewards by card">
        <table><thead><tr><th>Card and rewards program</th><th>Estimated earnings</th><th>Eligible net spending by rate</th></tr></thead>
          <tbody>{estimates.map(({ account, product, rate, breakdown, earned }) => <tr key={account.id}>
            <th scope="row">{account.name}<div className="muted">{rate.pool}{account.name.toLowerCase().includes(product.toLowerCase()) ? '' : ` · ${product}`}</div></th>
            <td className="amount">{formatEarnings(earned, rate.unit)}</td>
            <td><ul className="reward-breakdown">{breakdown.map(({ category, perDollar, spend }) =>
              <li key={`${category}:${perDollar}`}><span>{earnLabels[category]} · {formatEarnRate(perDollar, rate.unit)}</span>
                <span className="amount">{formatUnits(spend, account.currency)}</span></li>)}</ul></td>
          </tr>)}</tbody>
        </table>
      </div>}
      {allEstimates.length > 0 && <EarnTransactions estimates={allEstimates} categories={spendingCategories}
        categoryPaths={categoryPaths} editable={Boolean(wallet)} busy={busy} save={save} />}
    </>}
  </section>;
}
