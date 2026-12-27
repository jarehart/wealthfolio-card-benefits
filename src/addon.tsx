import type { Account, AddonContext } from '@wealthfolio/addon-sdk';
import { useEffect, useRef, useState } from 'react';
import { Attribution } from '../shared/attribution.tsx';
import { canonicalDecimal, decimalUnits, formatUnits, storedJson, todayUtc, validDate } from '../shared/addon-values.ts';
import {
  benefitSchema, confirmCredit, frequencies, readCard, readCardActivity, reportWindows, reviewCredits, scanRange,
  type Card, type Credit, type ReviewedCredit,
} from './benefits.ts';
import { programs, suggestProgram, type Program } from './catalog.ts';
import { PresetPicker } from './preset-picker.tsx';
import { addPresets, withProgramBenefits, type CreditDraft } from './presets.ts';
import { RewardsView } from './rewards-view.tsx';
import { trackerId } from '../shared/balance-history.ts';
import { useBalanceRecords } from '../shared/balance-storage.tsx';
import { RewardsOverview } from './rewards-overview.tsx';
import { AnniversarySetting } from './anniversary-setting.tsx';
import { readWallet, rewardsStorageKey } from './rewards.ts';
import '../shared/addon-layout.css';
import './card-benefits.css';

type Api = AddonContext['api'];

function BenefitEditor({ year, busy, currency, save }: {
  year: string; busy: boolean; currency: string; save: (form: FormData) => Promise<boolean>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div className="card-custom">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>Add a custom benefit</button>
      {open && <form ref={form} onSubmit={(event) => event.preventDefault()}>
        <div className="grid">
          <label>Benefit name<input name="name" placeholder="Dining credit" maxLength={100} /></label>
          <label>Matches statement text<input name="match" placeholder="DINING CREDIT" maxLength={120} />
            <span className="muted">Use words from the credit’s description or payee. Use | between alternatives.</span>
          </label>
          <label>Limit per period ({currency})<input name="cap" inputMode="decimal" placeholder="150.00" /></label>
          <label>Resets<select name="cadence" defaultValue="yearly">
            {Object.entries(frequencies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>Effective from<input type="date" name="startsOn" defaultValue={`${year}-01-01`} /></label>
          <label>Ends on<input type="date" name="endsOn" /><span className="muted">Required for a one-time credit.</span></label>
        </div>
        <button type="button" className="primary" disabled={busy} onClick={async () => {
          if (form.current && await save(new FormData(form.current))) {
            form.current.reset();
            setOpen(false);
          }
        }}>Save benefit</button>
      </form>}
    </div>
  );
}

function CreditRow({ credit, currency, busy, decide, undo }: {
  credit: ReviewedCredit; currency: string; busy: boolean;
  decide: (credit: Credit, benefitId?: string) => void; undo: (id: string) => void;
}) {
  return <tr>
    <td>{credit.date}</td><th scope="row">{credit.text || 'Unnamed statement credit'}</th>
    <td className="amount">{formatUnits(decimalUnits(credit.amount), currency)}</td>
    <td>{credit.decision
      ? <>
        <p>{credit.decision.kind === 'dismissed' ? 'Dismissed'
          : credit.counted > 0n ? `Confirmed · ${formatUnits(credit.counted, currency)}`
            : 'Changed in Wealthfolio · review again'}</p>
        <button type="button" disabled={busy} onClick={() => undo(credit.id)}>
          {credit.decision.kind === 'dismissed' ? 'Restore to review' : 'Uncount credit'}
        </button>
      </>
      : credit.automatic ? <>
        <p><strong>Detected · {formatUnits(credit.counted, currency)}</strong><br />{credit.automatic}</p>
        <button type="button" disabled={busy} onClick={() => decide(credit)}>Exclude credit</button>
      </> : <div className="toolbar">
        {credit.options.map(({ window, available }) => <button
          key={window.key} type="button" disabled={busy || available <= 0n}
          onClick={() => decide(credit, window.benefit.id)}
        >{available > 0n ? `Count ${formatUnits(available, currency)} toward ${window.benefit.name}`
            : `${window.benefit.name} limit reached`}</button>)}
        <button type="button" disabled={busy} onClick={() => decide(credit)}>Dismiss</button>
      </div>}</td>
  </tr>;
}

function CardDetail({ account, enrolled, api, onRewardsRefresh }: {
  account: Account; enrolled: boolean | null; api: Api; onRewardsRefresh: () => void;
}) {
  const key = `card-v1:${account.id}`;
  const feeInput = useRef<HTMLInputElement>(null);
  const [snapshot, setSnapshot] = useState<{ value: string | null; card: Card } | null>(null);
  const [year, setYear] = useState(todayUtc().slice(0, 4));
  const [scanned, setScanned] = useState<({ year: string } & Awaited<ReturnType<typeof readCardActivity>>) | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [cardSettings, setCardSettings] = useState(false);
  const [editFee, setEditFee] = useState(false);
  const [showFees, setShowFees] = useState(false);
  const [allPeriods, setAllPeriods] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api.storage.get(key).then((value) => {
      if (active) setSnapshot({ value, card: readCard(value) });
    }).catch(() => { if (active) setError('Could not load the saved settings for this card.'); });
    return () => { active = false; };
  }, [api, key]);
  const card = snapshot?.card;
  const loaded = Boolean(card);
  const currency = account.currency;
  const program = programs.find(({ id }) => id === card?.programId) ?? suggestProgram(account.name);
  const activeCard = card && withProgramBenefits(card, program, currency);
  const hasAnniversaryBenefits = program?.credits?.some(({ cadence }) => cadence === 'anniversary') ||
    card?.benefits.some(({ cadence }) => cadence === 'anniversary');
  const hasYear = validDate(`${year}-01-01`);
  const windows = reportWindows(activeCard?.benefits ?? [], year);
  const { start, end } = scanRange(windows, year);
  const currentScan = scanned?.year === year ? scanned : null;
  const credits = currentScan?.credits;
  const review = activeCard && credits ? reviewCredits(activeCard, credits, windows, year) : null;
  const fee = card?.fees[year];
  const feeRows = currentScan?.fees.filter(({ date }) => date.startsWith(`${year}-`)) ?? [];
  const netFees = feeRows.reduce((net, row) => net + decimalUnits(row.amount) * (row.refund ? -1n : 1n), 0n);
  const feeUnits = fee !== undefined ? decimalUnits(fee) : feeRows.length ? netFees : null;
  const today = todayUtc();
  const asOf = today.startsWith(`${year}-`) ? today : `${year}-12-31`;
  const currentWindows = new Map<string, (typeof windows)[number]>();
  for (const window of windows) {
    if (window.start <= asOf || !currentWindows.has(window.benefit.id)) currentWindows.set(window.benefit.id, window);
  }
  const visibleWindows = windows.filter(({ benefit, key }) => benefit.cadence === 'half-year' ||
    currentWindows.get(benefit.id)?.key === key);
  const upcoming = review ? windows.find((window) => !window.benefit.estimatedWindow && window.start <= today &&
    window.end >= today && (review.used.get(window.key) ?? 0n) < decimalUnits(window.benefit.cap)) : null;
  const pending = review?.rows.filter(({ decision, automatic, options }) => !decision && !automatic && options.some(({ available }) => available > 0n)).length ?? 0;

  useEffect(() => {
    let active = true;
    setScanError('');
    setScanned(null);
    setScanning(Boolean(loaded && enrolled && hasYear));
    if (loaded && enrolled && hasYear) {
      readCardActivity((request) => active
        ? api.spending.searchCashActivities(request) : Promise.reject(new Error('Scan stopped.')), account.id, currency, start, end)
        .then((result) => { if (active) setScanned({ year, ...result }); })
        .catch((cause: unknown) => {
          if (active) setScanError(cause instanceof Error && (/during the scan|too many activities/.test(cause.message))
            ? cause.message : 'Could not read card activity in this profile.');
        })
        .finally(() => { if (active) setScanning(false); });
    }
    return () => { active = false; };
  }, [account.id, api, currency, enrolled, hasYear, loaded, start, end, year, refresh]);

  async function update(change: (card: Card) => Card, message: string) {
    if (!snapshot || busy) return false;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const value = await api.storage.get(key);
      if (value !== snapshot.value) {
        setSnapshot({ value, card: readCard(value) });
        setError('Saved settings changed. Review the latest settings and try again.');
        return false;
      }
      const next = change(snapshot.card);
      const nextValue = storedJson(next);
      await api.storage.set(key, nextValue);
      setSnapshot({ value: nextValue, card: next });
      setNotice(message);
      return true;
    } catch (cause) {
      setError(cause instanceof Error && (cause.message.includes('storage limit') ||
        cause.message.includes('already been reviewed') || cause.message.includes('remaining credit'))
        ? cause.message : 'Could not save the change in Wealthfolio.');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function addBenefit(form: FormData) {
    const id = trackerId();
    const result = benefitSchema.safeParse({ ...Object.fromEntries(form), id, endsOn: form.get('endsOn') || null });
    if (!result.success) {
      const issue = result.error.issues[0];
      const fields = { name: 'a benefit name', match: 'statement text to match', cap: 'a positive limit', startsOn: 'a valid start date' };
      const field = fields[issue.path[0] as keyof typeof fields];
      setNotice('');
      setError(field ? `Enter ${field}.` : issue.message);
      return Promise.resolve(false);
    }
    return update((current) => ({
      ...current, benefits: [...current.benefits, result.data],
    }), 'Benefit saved.');
  }

  async function applyProgram(program: Program, drafts: CreditDraft[]) {
    if (!card) return false;
    let next: Card;
    try { next = addPresets(card, program, drafts, currency); }
    catch (cause) {
      setNotice('');
      setError(cause instanceof Error ? cause.message : 'Check the selected credits and try again.');
      return false;
    }
    const message = drafts.length ? 'Card benefit settings saved.' : 'Card program saved.';
    if (!await update(() => next, message)) return false;
    if (card.programId !== next.programId) onRewardsRefresh();
    setCardSettings(false);
    return true;
  }

  function decide(credit: Credit, benefitId?: string) {
    if (!credits || !activeCard) return;
    void update((current) => ({
      ...current,
      decisions: { ...current.decisions, [credit.id]: benefitId
        ? confirmCredit(activeCard, credit, benefitId, credits, windows, year) : { kind: 'dismissed' } },
    }), benefitId ? 'Statement credit counted.' : 'Statement credit dismissed.');
  }

  function undo(id: string) {
    void update((current) => {
      const decisions = { ...current.decisions };
      delete decisions[id];
      return { ...current, decisions };
    }, 'Review decision cleared.');
  }

  function saveFee(value: string) {
    let amount: string | null;
    try { amount = value.trim() ? canonicalDecimal(value.trim()) : null; }
    catch { setNotice(''); setError('Enter the net annual fee as a nonnegative decimal.'); return; }
    void update((current) => {
      const fees = { ...current.fees };
      if (amount === null) delete fees[year];
      else fees[year] = amount;
      return { ...current, fees };
    }, amount === null ? 'Fee entry cleared.' : 'Annual fee saved.');
  }

  return <>
    {(error || scanError) && <p className="notice" role="alert">{error || scanError}</p>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {!card && !error && <p role="status">Loading saved card settings…</p>}
    {card && <>
      <section className="panel card-summary" aria-label="Annual card summary">
        <div className="card-summary-heading">
          <div>
            <h2>{program ? `${program.issuer} ${program.name}`.trim() : 'Annual card summary'}</h2>
            {program ? <p className="muted">
              {card.programId ? account.name : 'Suggested from the account name'}{card.programId ? '' : ' · Benefit presets loaded'}
            </p> : <p className="muted">Choose a card product to load its benefits.</p>}
          </div>
          <button type="button" aria-expanded={cardSettings} onClick={() => setCardSettings(!cardSettings)}>
            {program ? 'Card product & terms' : 'Choose card product'}
          </button>
        </div>
        {enrolled === false && <p className="notice">Enable this card in Wealthfolio Spending, then reload Card Benefits.</p>}
        {enrolled === null && <p className="muted">Checking Wealthfolio Spending enrollment…</p>}
        <div className="toolbar card-summary-controls">
          <label>Calendar year<input type="number" min="1900" max="9998" value={year} disabled={busy}
            onChange={(event) => { setYear(event.target.value); setNotice(''); setShowFees(false); setEditFee(false); }} /></label>
          <button type="button" disabled={!enrolled || !hasYear || scanning || busy} onClick={() => {
            setRefresh(refresh + 1);
            onRewardsRefresh();
          }}>
            {scanning ? 'Reading activity…' : 'Refresh account activity'}
          </button>
        </div>
        <dl className="metrics card-metrics">
          <div><dt>Annual fee paid</dt><dd>{feeUnits === null ? scanning ? 'Checking…' : 'Unavailable' : formatUnits(feeUnits, currency)}</dd>
            <dd className="muted card-metric-note">{fee !== undefined ? 'Manual entry' : feeRows.length ? 'Detected from posted activity' : 'Uses posted annual-fee entries'}</dd></div>
          <div><dt>Statement credits</dt><dd>{review ? formatUnits(review.total, currency) : scanning ? 'Checking…' : 'Unavailable'}</dd>
            {pending > 0 && <dd className="muted card-metric-note">{pending} {pending === 1 ? 'match' : 'matches'} to review</dd>}</div>
          <div><dt>Effective annual cost</dt><dd>{review && feeUnits !== null ? formatUnits(feeUnits - review.total, currency) : 'Unavailable'}</dd></div>
        </dl>
        {upcoming && <p>Next unused credit expires {upcoming.end} · {upcoming.benefit.name}</p>}
        {hasYear && <div className="toolbar card-summary-actions">
          <button type="button" aria-expanded={editFee} onClick={() => setEditFee(!editFee)}>
            {feeUnits === null ? 'Enter annual fee' : 'Edit annual fee'}
          </button>
          {feeRows.length > 0 && <button type="button" aria-expanded={showFees} onClick={() => setShowFees(!showFees)}>View fee activity</button>}
        </div>}
        {hasYear && editFee && <div className="toolbar">
          <label>Net fee paid ({currency})<input key={fee ?? 'unknown'} ref={feeInput} defaultValue={fee ?? ''} inputMode="decimal" />
            <span className="muted">Use 0 for a waived fee. Clear this field to use detected activity.</span>
          </label>
          <button type="button" className="primary" disabled={busy} onClick={() => {
            if (feeInput.current) saveFee(feeInput.current.value);
          }}>Save annual fee</button>
        </div>}
        {showFees && <div className="table" tabIndex={0} role="region" aria-label="Annual fee transactions">
          <table><thead><tr><th>Date</th><th>Statement description</th><th>Amount</th></tr></thead>
            <tbody>{feeRows.map((row) => <tr key={row.id}><td>{row.date}</td><td>{row.text}</td>
              <td className="amount">{formatUnits(decimalUnits(row.amount) * (row.refund ? -1n : 1n), currency)}</td></tr>)}</tbody>
          </table>
        </div>}
      </section>
      {(hasAnniversaryBenefits || cardSettings || card.anniversaryAnchor) &&
        <AnniversarySetting stored={card.anniversaryAnchor} busy={busy}
          save={(date) => update((current) => ({ ...current, anniversaryAnchor: date }), 'Card anniversary saved.')} />}
      {cardSettings && <PresetPicker account={account} savedProgram={card.programId} anniversary={card.anniversaryAnchor}
        benefits={card.benefits} busy={busy} apply={applyProgram} />}
      {hasYear && <BenefitEditor key={year} year={year} busy={busy} currency={currency} save={addBenefit} />}
      {windows.length > 0 && <section className="panel" aria-label="Benefit windows">
        <div className="card-summary-heading">
          <h2>Benefit windows</h2>
          {windows.length > visibleWindows.length && <button type="button" aria-pressed={allPeriods} onClick={() => setAllPeriods(!allPeriods)}>
            {allPeriods ? 'Show latest periods' : 'View all periods'}
          </button>}
        </div>
        {windows.some(({ benefit }) => benefit.estimatedWindow && !benefit.multiYear) &&
          <p className="muted">Set the card anniversary to see the unused amount for anniversary benefits.</p>}
        <div className="table" tabIndex={0} role="region" aria-label="Scrollable benefit windows">
          <table><thead><tr><th>Benefit</th><th>Available through</th><th>Limit</th><th>Usage</th><th>Unused</th></tr></thead>
            <tbody>{(allPeriods ? windows : visibleWindows).map((window) => {
              const cap = decimalUnits(window.benefit.cap);
              const used = review ? review.used.get(window.key) ?? 0n : null;
              const period = window.benefit.cadence === 'half-year'
                ? Number(window.start.slice(5, 7)) <= 6 ? 'Jan–Jun' : 'Jul–Dec'
                : undefined;
              return <tr key={window.key}>
                <th scope="row">{window.benefit.name}<div className="muted">{window.benefit.multiYear ? 'Multi-year reimbursement' : window.benefit.estimatedWindow ? 'Issuer anniversary' : period ?? frequencies[window.benefit.cadence]}</div>
                  {window.benefit.preset && <div className="muted">Issuer preset checked {window.benefit.preset.checkedOn}</div>}
                </th>
                <td>{window.benefit.multiYear ? 'Issuer renewal cycle' : window.benefit.estimatedWindow ? 'Reset date needed' : <>{window.start} to {window.end}
                  {window.end < today && <div className="muted">Ended</div>}</>}</td>
                <td className="amount">{formatUnits(cap, currency)}
                  {window.benefit.tsaCap && <div className="muted">TSA PreCheck · {formatUnits(decimalUnits(window.benefit.tsaCap), currency)}</div>}
                </td>
                <td className="amount">
                  {formatUnits(used, currency)}
                  {used !== null && !window.benefit.estimatedWindow && <progress className="benefit-progress" max={1000}
                    value={Number((used > cap ? cap : used) * 1000n / cap)}
                    aria-label={`${window.benefit.name}, ${period ?? window.start} usage`} />}
                </td>
                <td className="amount">{window.benefit.estimatedWindow ? '—' : formatUnits(used === null ? null : cap - used, currency)}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </section>}
      {review && <section className="panel" aria-label="Review posted credits">
        <h2>Credit activity</h2>
        <p className="muted">Clearly labeled posted credits count automatically. Review any remaining matches or exclude a reversed credit.</p>
        {review.missing.map(([id, decision]) => <div className="toolbar" key={id}>
          <span>Previously confirmed credit from {decision.kind === 'confirmed' ? decision.date : ''} is missing or void. It was excluded.</span>
          <button type="button" disabled={busy} onClick={() => undo(id)}>Clear saved confirmation</button>
        </div>)}
        {review.rows.length === 0 ? <p>No matching posted credits in the selected benefit windows.</p>
          : <div className="table" role="region" aria-label="Scrollable credit review" tabIndex={0}>
            <table><thead><tr><th>Date</th><th>Statement text</th><th>Posted amount</th><th>Review</th></tr></thead>
              <tbody>{review.rows.map((credit) => <CreditRow key={credit.id} credit={credit} currency={currency}
                busy={busy} decide={decide} undo={undo} />)}</tbody></table>
          </div>}
      </section>}
    </>}
  </>;
}

const sections = { benefits: 'Card benefits', rewards: 'Points & perks' } as const;

function CardBenefits({ api }: { api: Api }) {
  const [rewardRevision, setRewardRevision] = useState(0);
  const rewardState = useBalanceRecords(api.storage, rewardsStorageKey, readWallet);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [section, setSection] = useState<keyof typeof sections>('benefits');
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [accountId, setAccountId] = useState('');
  const [enrolled, setEnrolled] = useState<string[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    api.accounts.getAll().then((accounts) => {
      if (active) setAccounts(accounts.filter((account) => account.accountType === 'CREDIT_CARD' && account.trackingMode === 'TRANSACTIONS'));
    }).catch(() => { if (active) setFailed(true); });
    api.spending.getContext().then((context) => {
      if (active) setEnrolled(context.enabled ? context.accountIds : []);
    }).catch(() => {});
    return () => { active = false; };
  }, [api]);
  const account = accounts?.find(({ id }) => id === accountId);
  return <main className="toolkit">
    <h1>Card Benefits</h1>
    <nav className="toolbar card-nav" aria-label="Card tracker sections">
      {Object.entries(sections).map(([id, label]) => <button key={id} type="button" aria-pressed={section === id}
        onClick={() => setSection(id as keyof typeof sections)}>{label}</button>)}
    </nav>
    <RewardsOverview api={api} accounts={accounts} enrolled={enrolled}
      wallet={rewardState.records} busy={rewardState.busy} save={rewardState.save} details={section === 'rewards'} revision={rewardRevision} />
    {section === 'benefits' ? <>
      <p className="muted">Choose a card to see its benefits, posted credits, and annual fee.</p>
      {failed ? <p role="alert">Could not read Wealthfolio accounts in this profile.</p>
        : accounts === null ? <p role="status">Loading credit-card accounts…</p>
          : !accounts.length ? <p>Add a transaction-mode credit-card account in Wealthfolio to get started.</p>
            : <div className="toolbar"><label>Wealthfolio credit card
              <select value={accountId} onChange={(event) => setAccountId(event.target.value)}>
                <option value="">Choose a credit card</option>
                {accounts.map(({ id, name, currency }) => <option key={id} value={id}>{name} · {currency}</option>)}
              </select>
            </label></div>}
      {account ? <CardDetail key={account.id} account={account} enrolled={enrolled?.includes(account.id) ?? null} api={api}
        onRewardsRefresh={() => setRewardRevision((current) => current + 1)} />
        : <>
          <button type="button" aria-expanded={catalogOpen} onClick={() => setCatalogOpen(!catalogOpen)}>Browse U.S. card programs</button>
          {catalogOpen && <PresetPicker />}
        </>}
    </> : <RewardsView state={rewardState} />}
    <Attribution />
  </main>;
}

export default function enable(ctx: AddonContext) {
  ctx.router.add({
    id: 'card-benefits', path: '/addons/family-toolkit-card-benefits',
    title: 'Credit Card Benefits Tracker', component: () => <CardBenefits api={ctx.api} />,
  });
}
