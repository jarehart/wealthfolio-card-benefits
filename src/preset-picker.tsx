import { useState } from 'react';
import { frequencies, type Benefit } from './benefits.ts';
import { catalogDate, issuers, programs, suggestProgram, type PresetCredit, type Program } from './catalog.ts';
import { initialDraft, savedPreset, type CreditDraft } from './presets.ts';

type EntryProps = {
  term: PresetCredit;
  saved?: Benefit;
  draft?: CreditDraft;
  disabled: boolean;
  hasAnniversary: boolean;
  setDraft: (draft: CreditDraft | undefined) => void;
};

function CreditEntry({ term, saved, draft, disabled, hasAnniversary, setDraft }: EntryProps) {
  return <div className="card-preset-credit">
    {saved ? <h4>{term.name} · Customized</h4> : <label className="check">
      <input type="checkbox" disabled={disabled} checked={Boolean(draft)}
        onChange={(event) => setDraft(event.target.checked ? initialDraft(term, term.effective ?? `${catalogDate.slice(0, 4)}-01-01`) : undefined)} />
      <strong>{term.name}</strong>
    </label>}
    <p>{frequencies[term.cadence]} · Up to USD {term.cap}{term.effective && ` · Terms effective ${term.effective}`}</p>
    <p className="muted">{term.terms}</p>
    {saved && (saved.cap !== term.cap || saved.cadence !== term.cadence) && <p className="notice">
      Your saved rule is USD {saved.cap} · {frequencies[saved.cadence]}. It still applies to your history.
    </p>}
    {draft && <div className="grid">
      <label>Benefit name<input value={draft.name} maxLength={100}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
      <label>Limit (USD)<input value={draft.cap} inputMode="decimal"
        onChange={(event) => setDraft({ ...draft, cap: event.target.value })} /></label>
      <label>Statement search text<input value={draft.match} maxLength={120}
        onChange={(event) => setDraft({ ...draft, match: event.target.value })} /></label>
      <label>Start tracking on<input type="date" value={draft.startsOn} min={term.effective}
        onChange={(event) => setDraft({ ...draft, startsOn: event.target.value })} /></label>
      {term.cadence === 'anniversary' && <label>{hasAnniversary ? 'Override issuer reset date (optional)' : 'Issuer benefit reset date'}
        <input type="date" value={draft.anniversaryAnchor}
          onChange={(event) => setDraft({ ...draft, anniversaryAnchor: event.target.value })} />
        <span className="muted">This month and day will repeat each year.</span>
      </label>}
    </div>}
  </div>;
}

type PickerProps = {
  account?: { name: string; currency: string };
  savedProgram?: string;
  anniversary?: string;
  benefits?: Benefit[];
  busy?: boolean;
  apply?: (program: Program, drafts: CreditDraft[]) => Promise<boolean>;
};

export function PresetPicker({ account, savedProgram, anniversary, benefits = [], busy = false, apply }: PickerProps) {
  const suggested = account && suggestProgram(account.name);
  const savedProduct = programs.find(({ id }) => id === savedProgram);
  const initial = savedProduct ?? suggested;
  const [issuer, setIssuer] = useState(initial?.issuer ?? '');
  const [id, setId] = useState(initial?.id ?? '');
  const [drafts, setDrafts] = useState<Record<string, CreditDraft>>({});
  const program = programs.find((program) => program.id === id);
  const available = issuers.find(({ name }) => name === issuer)?.programs;
  const canApply = Boolean(apply && account?.currency === 'USD');
  const selections = Object.values(drafts);
  return <section className="panel" aria-label="Card product and terms">
    <h2>Card product and terms</h2>
    {suggested && !savedProgram && <p>Suggested from the account name · <strong>{suggested.issuer} {suggested.name}</strong>. Confirm you have this card before adding its benefits.</p>}
    <div className="toolbar">
      <label>Issuer or program<select value={issuer} onChange={(event) => {
        const issuer = event.target.value;
        setIssuer(issuer);
        const choices = issuers.find(({ name }) => name === issuer)?.programs;
        setId(choices?.length === 1 ? choices[0].id : '');
        setDrafts({});
      }}><option value="">Choose a program</option>
        {issuers.map(({ name }) => <option key={name}>{name}</option>)}</select></label>
      <label>Card product<select value={id} disabled={!issuer} onChange={(event) => {
        setId(event.target.value); setDrafts({});
      }}><option value="">Choose a card</option>
        {available?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
    </div>
    {program && <>
      <h2>{program.issuer} {program.name}</h2>
      <p>{program.rewards}</p>
      {program.annualFee !== undefined && <p className="muted">Published annual card fee · USD {program.annualFee}. Record what you actually paid in the annual summary.</p>}
      {program.perks?.length && <ul>{program.perks.map((perk) => <li key={perk}>{perk}</li>)}</ul>}
      <label className="card-source">Issuer terms URL · checked {catalogDate}
        <input readOnly value={program.url} onFocus={(event) => event.currentTarget.select()} />
      </label>
      {Boolean(program.credits?.length) && <>
        <h3>Statement credits</h3>
        <p className="muted">Benefits load with the card. Select a credit below to customize its limit, dates, or matching text.</p>
        {program.credits?.map((term) => <CreditEntry key={term.id} term={term}
          saved={savedPreset(benefits, program.id, term.id)} draft={drafts[term.id]} disabled={!canApply || busy} hasAnniversary={Boolean(anniversary)}
          setDraft={(draft) => setDrafts((current) => {
            const next = { ...current };
            if (draft) next[term.id] = draft;
            else delete next[term.id];
            return next;
          })} />)}
      </>}
      {canApply ? <div className="toolbar">
        <button type="button" className="primary" disabled={busy || (!selections.length && program.id === savedProgram)} onClick={async () => {
          if (await apply?.(program, selections)) setDrafts({});
        }}>{selections.length ? 'Save benefit settings' : 'Save card program'}</button>
      </div> : <p className="muted">Choose a USD credit-card account to use these presets.</p>}
    </>}
  </section>;
}
