import type { SpendCategory } from '@wealthfolio/addon-sdk';
import { useRef, useState } from 'react';
import { formatUnits } from '../shared/addon-values.ts';
import type { SaveRecords } from '../shared/balance-storage.tsx';
import { EarnRulesView } from './earn-rules-view.tsx';
import type { CategoryPaths } from './earn-rules.ts';
import { earnLabels, type Rate } from './earn-rates.ts';
import { displayRateInput, formatEarnings, formatEarnRate, type EarnTransaction, type estimateEarned } from './reward-estimates.ts';
import { earnOverrideKey, setEarnOverride, type Wallet } from './rewards.ts';

type Estimate = ReturnType<typeof estimateEarned>[number];
const pageSize = 20;

function RateEditor({ transaction, rate, busy, close, save }: {
  transaction: EarnTransaction; rate: Rate; busy: boolean;
  close: () => void; save: (value: string | null) => Promise<boolean>;
}) {
  const unit = rate.unit;
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(displayRateInput(transaction.override ?? transaction.rule?.perDollar ?? transaction.automatic, unit));
  const [error, setError] = useState(false);
  const choices = new Set([rate.perDollar, ...Object.values(rate.categories ?? {}), ...(rate.manualRates ?? [])]);
  const saveChange = async (input: string | null) => {
    setError(false);
    if (await save(input)) close();
    else setError(true);
  };
  const saveRate = () => {
    if (!busy && input.current?.reportValidity()) void saveChange(value);
  };

  return <div className="earn-rate-editor">
    <label>{unit === 'cash' ? 'Cash-back rate (%)' : 'Earn rate per $1'}
      <input ref={input} autoFocus required type="number" inputMode="decimal" min="0" max="100" step="0.0001"
        list="earn-rate-choices" value={value} disabled={busy} onChange={(event) => setValue(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.repeat && !event.nativeEvent.isComposing) {
            event.preventDefault();
            saveRate();
          }
        }} />
    </label>
    <datalist id="earn-rate-choices">
      {[...choices].map((choice) => <option key={choice} value={displayRateInput(choice, unit)} />)}
    </datalist>
    <div className="toolbar">
      <button type="button" className="primary" disabled={busy} onClick={saveRate}>Save rate</button>
      {transaction.override !== undefined && <button type="button" disabled={busy}
        onClick={() => void saveChange(null)}>{transaction.rule ? 'Use card rule' : 'Use automatic rate'}</button>}
      <button type="button" disabled={busy} onClick={close}>Cancel</button>
    </div>
    {error && <span role="alert">Could not save this rate. Check the rate and try again.</span>}
  </div>;
}

function TransactionRows({ card, editable, busy, save }: {
  card: Estimate; editable: boolean; busy: boolean; save: SaveRecords<Wallet>;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<string | null>(null);
  const [manualOnly, setManualOnly] = useState(false);
  const { account, programId, rate, terms, transactions } = card;
  const term = query.trim().toLowerCase();
  const filtered = transactions.filter((transaction) => (!manualOnly || transaction.override !== undefined)
    && (!term || transaction.label.toLowerCase().includes(term) || transaction.date.includes(term)));
  const activePage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const offset = activePage * pageSize;

  return <>
    <div className="toolbar earn-transaction-filters">
      <label>Find a transaction
        <input type="search" placeholder="Merchant or date" value={query} onChange={(event) => {
          setQuery(event.currentTarget.value);
          setPage(0);
          setEditing(null);
        }} />
      </label>
      <label className="earn-manual-filter">
        <input type="checkbox" checked={manualOnly} onChange={(event) => {
          setManualOnly(event.currentTarget.checked);
          setPage(0);
          setEditing(null);
        }} /> Manual rates only
      </label>
      <a href={terms} target="_blank" rel="noreferrer">Issuer earning terms</a>
    </div>
    {filtered.length === 0 ? <p>No matching transactions.</p> : <>
      <div className="table earn-transaction-table" tabIndex={0} role="region" aria-label="Eligible card transactions">
        <table>
          <thead><tr><th>Transaction</th><th>Eligible amount</th><th>Earn rate</th><th>Estimated earnings</th></tr></thead>
          <tbody>{filtered.slice(offset, offset + pageSize).map((row) => <tr key={row.id}>
            <th scope="row">{row.label}<div className="muted">{row.date}
              {!row.hasTransactionText && ' · Merchant unavailable'}
            </div></th>
            <td className="amount">{formatUnits(row.amount, account.currency)}</td>
            <td>
              <strong>{formatEarnRate(row.override ?? row.rule?.perDollar ?? row.automatic, rate.unit)}</strong>
              <div className="muted">{row.override === undefined ? (row.rule ? `Card rule · ${row.rule.label}` : earnLabels[row.category])
                : row.rule ? `Manual · Card rule ${formatEarnRate(row.rule.perDollar, rate.unit)}`
                  : `Manual · Auto ${formatEarnRate(row.automatic, rate.unit)}`}</div>
              {editing === row.id ? <RateEditor transaction={row} rate={rate} busy={busy} close={() => setEditing(null)}
                save={(value) => save((wallet) => setEarnOverride(wallet,
                  earnOverrideKey(account.id, programId, row.id), value, rate.unit), value === null
                  ? 'Default estimate restored for this transaction.' : 'Earn rate saved.')} />
                : <button type="button" disabled={!editable || busy} aria-label={`Edit earn rate for ${row.label}`}
                  onClick={() => setEditing(row.id)}>Edit rate</button>}
            </td>
            <td className="amount">{formatEarnings(row.earned, rate.unit, account.currency)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {filtered.length > pageSize && <div className="toolbar earn-transaction-pages">
        <button type="button" disabled={activePage === 0} onClick={() => {
          setPage(activePage - 1);
          setEditing(null);
        }}>Previous</button>
        <span>{offset + 1}–{Math.min(offset + pageSize, filtered.length)} of {filtered.length}</span>
        <button type="button" disabled={offset + pageSize >= filtered.length} onClick={() => {
          setPage(activePage + 1);
          setEditing(null);
        }}>Next</button>
      </div>}
    </>}
  </>;
}

export function EarnTransactions({ estimates, categories, categoryPaths, editable, busy, save }: {
  estimates: Estimate[]; categories: SpendCategory[]; categoryPaths: CategoryPaths; editable: boolean; busy: boolean; save: SaveRecords<Wallet>;
}) {
  const [accountId, setAccountId] = useState('');
  const card = estimates.find(({ account }) => account.id === accountId) ?? estimates[0];
  return <div className="earn-transactions">
    <h3>Card reward estimates</h3>
    <label>Rewards card
      <select value={card.account.id} onChange={(event) => setAccountId(event.currentTarget.value)}>
        {estimates.map(({ account }) => <option key={account.id} value={account.id}>{account.name}</option>)}
      </select>
    </label>
    <EarnRulesView key={`rules:${card.account.id}:${card.programId}`} card={card} categories={categories}
      categoryPaths={categoryPaths} editable={editable} busy={busy} save={save} />
    <section aria-label="Transaction earn rates">
      <h4>Transaction earn rates</h4>
      {card.transactions.length > 0
        ? <TransactionRows key={card.account.id} card={card} editable={editable} busy={busy} save={save} />
        : <p>No eligible activity on this card this year.</p>}
    </section>
  </div>;
}
