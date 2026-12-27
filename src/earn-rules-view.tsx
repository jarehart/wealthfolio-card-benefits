import { useState } from 'react';
import type { SpendCategory } from '@wealthfolio/addon-sdk';
import { trackerId } from '../shared/balance-history.ts';
import type { SaveRecords } from '../shared/balance-storage.tsx';
import { earnRuleLabels, matchesEarnRule, type CategoryPaths, type EarnRule } from './earn-rules.ts';
import { displayRateInput, formatEarnRate, type estimateEarned } from './reward-estimates.ts';
import { changeEarnRules, earnCardKey, saveEarnRule, type Wallet } from './rewards.ts';

type Estimate = ReturnType<typeof estimateEarned>[number];
type Props = {
  card: Estimate;
  categories: SpendCategory[];
  categoryPaths: CategoryPaths;
  editable: boolean;
  busy: boolean;
  save: SaveRecords<Wallet>;
};

function RuleEditor({ card, categories, categoryPaths, busy, save, rule, close }: Props & {
  rule?: EarnRule; close: () => void;
}) {
  const [kind, setKind] = useState<EarnRule['kind']>(rule?.kind ?? 'merchant');
  const [target, setTarget] = useState(rule?.target ?? '');
  const [value, setValue] = useState(rule ? displayRateInput(rule.perDollar, card.rate.unit) : '');
  const [error, setError] = useState(false);
  const merchants = [...new Set(card.transactions.flatMap(({ evidence }) => evidence.merchants))].sort((a, b) => a.localeCompare(b));
  const activePath = categoryPaths.get(target) ?? (rule?.target === target ? rule.label : undefined);
  const rateValid = /^\d{1,3}(?:\.\d{1,4})?$/.test(value.trim()) && Number(value) <= 100;
  const matches = target.trim() ? card.transactions.filter(({ evidence }) =>
    matchesEarnRule({ kind, target }, evidence, categoryPaths)) : [];
  const key = earnCardKey(card.account.id, card.programId);
  const submit = async () => {
    setError(false);
    const label = kind === 'category' ? activePath ?? '' : target.trim();
    const draft = { kind, target, label, id: rule?.id ?? trackerId() };
    if (await save((wallet) => saveEarnRule(wallet, key, draft, value, card.rate.unit), 'Card earning rule saved.')) close();
    else setError(true);
  };

  return <div className="earn-rule-editor">
    <div className="grid">
      <label>Match by
        <select value={kind} disabled={busy} onChange={(event) => {
          setKind(event.currentTarget.value as EarnRule['kind']);
          setTarget('');
        }}>
          {Object.entries(earnRuleLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      {kind === 'category' ? <label>Spending category
        <select value={target} disabled={busy} onChange={(event) => setTarget(event.currentTarget.value)}>
          <option value="">Choose a category</option>
          {activePath && !categoryPaths.has(target) && <option value={target}>{activePath} (unavailable)</option>}
          {categories.map(({ categoryId, path }) => <option key={categoryId} value={categoryId}>{path}</option>)}
        </select>
        {!categories.length && <span className="muted">Spending categories are unavailable.</span>}
      </label> : <label>{kind === 'merchant' ? 'Merchant name' : 'Words in statement description'}
        <input value={target} disabled={busy} list={kind === 'merchant' ? 'earn-rule-merchants' : undefined}
          maxLength={240} onChange={(event) => setTarget(event.currentTarget.value)} />
        <span className="muted">{kind === 'merchant' ? 'Matches the full synced merchant name.'
          : 'Use a phrase from the transaction description.'}</span>
      </label>}
      <label>{card.rate.unit === 'cash' ? 'Cash-back rate (%)' : 'Rule earn rate per $1'}
        <input type="number" inputMode="decimal" min="0" max="100" step="0.0001" value={value} disabled={busy}
          onChange={(event) => setValue(event.currentTarget.value)} />
      </label>
    </div>
    <datalist id="earn-rule-merchants">
      {merchants.slice(0, 400).map((merchant) => <option key={merchant} value={merchant} />)}
    </datalist>
    {target.trim() && <div className="earn-rule-preview">
      <p role="status">Matches {matches.length} eligible {matches.length === 1 ? 'transaction' : 'transactions'} this year.</p>
      {matches.length > 0 && <ul>{matches.slice(0, 3).map(({ id, date, label }) => <li key={id}>{date} · {label}</li>)}</ul>}
    </div>}
    <div className="toolbar">
      <button type="button" className="primary" disabled={busy || !rateValid || !target.trim() || (kind === 'category' && !activePath)}
        onClick={() => void submit()}>Save rule</button>
      <button type="button" disabled={busy} onClick={close}>Cancel</button>
    </div>
    {error && <p role="alert">Could not save this rule. Check the rate and make sure the match is unique.</p>}
  </div>;
}

export function EarnRulesView(props: Props) {
  const { card, editable, busy, save, categoryPaths } = props;
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [confirmRemoval, setConfirmRemoval] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const key = earnCardKey(card.account.id, card.programId);
  const selected = card.rules.find(({ id }) => id === editing);

  const remove = async (id: string) => {
    setError(false);
    if (await save((wallet) => changeEarnRules(wallet, key, (rules) => rules.filter((rule) => rule.id !== id)),
      'Card earning rule removed.')) setConfirmRemoval(null);
    else setError(true);
  };

  const prioritize = async (id: string) => {
    setError(false);
    const changed = await save((wallet) => changeEarnRules(wallet, key, (rules) => [
      ...rules.filter((rule) => rule.id === id), ...rules.filter((rule) => rule.id !== id),
    ]), 'Card earning rule moved to the top.');
    setError(!changed);
  };

  return <section className="earn-rules" aria-label="Card earning rules">
    <div className="card-summary-heading">
      <h4>Card earning rules</h4>
      <button type="button" disabled={!editable || busy || editing !== null} onClick={() => {
        setConfirmRemoval(null);
        setEditing('new');
      }}>Add a rule</button>
    </div>
    <p className="muted">The first matching rule sets the rate for this card’s estimate. A rate set on an individual transaction comes first.</p>
    {card.rules.length > 0 && <ul className="earn-rule-list">
      {card.rules.map((rule, index) => {
        const label = rule.kind === 'category' ? categoryPaths.get(rule.target) ?? rule.label : rule.label;
        return <li key={rule.id}>
          <div>
            <strong>{label} · {formatEarnRate(rule.perDollar, card.rate.unit)}</strong>
            <div className="muted">{earnRuleLabels[rule.kind]}</div>
          </div>
          {confirmRemoval === rule.id ? <div className="toolbar">
            <button type="button" disabled={busy} onClick={() => void remove(rule.id)}>Confirm removal</button>
            <button type="button" disabled={busy} onClick={() => setConfirmRemoval(null)}>Cancel</button>
          </div> : <div className="toolbar">
            <button type="button" disabled={!editable || busy || editing !== null} aria-label={`Edit rule for ${label}`}
              onClick={() => {
                setConfirmRemoval(null);
                setEditing(rule.id);
              }}>Edit</button>
            {index > 0 && <button type="button" disabled={!editable || busy || editing !== null}
              onClick={() => void prioritize(rule.id)}>Move to top</button>}
            <button type="button" disabled={!editable || busy || editing !== null} aria-label={`Remove rule for ${label}`}
              onClick={() => setConfirmRemoval(rule.id)}>Remove</button>
          </div>}
        </li>;
      })}
    </ul>}
    {(editing === 'new' || selected) && <RuleEditor key={editing} {...props} rule={selected} close={() => setEditing(null)} />}
    {error && <p role="alert">Could not update the card rules. Try again.</p>}
  </section>;
}
