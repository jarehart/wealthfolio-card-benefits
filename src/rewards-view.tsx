import { useState } from 'react';
import { formatUnits, todayUtc } from '../shared/addon-values.ts';
import { BalanceDetails, Entry } from '../shared/balance-entry.tsx';
import { amount, recordMovement, trackerId } from '../shared/balance-history.ts';
import { BalanceStatus, useBalanceRecords, type SaveRecords } from '../shared/balance-storage.tsx';
import { recordPerk, startReward, type Reward, type Wallet } from './rewards.ts';

import { valuationRates } from './reward-estimates.ts';
const rewardNames = [
  'Chase Ultimate Rewards', 'American Express Membership Rewards', 'Capital One miles', 'Citi ThankYou Points',
  'Bank of America rewards', 'Robinhood rewards', 'Apple Daily Cash', 'Wells Fargo Rewards', 'Discover Cashback Bonus',
  'U.S. Bank rewards', 'Bilt Points', 'Bilt Cash', 'JetBlue TrueBlue',
];

const actions = { set: 'Set balance', add: 'Add earned rewards', use: 'Redeem rewards' };

function formatReward(value: bigint, reward: Reward) {
  if (reward.currency) return formatUnits(value, reward.currency);
  return `${formatUnits(value, '').trim().replace(/\.00$/, '')} ${reward.units}`;
}

function Rewards({ wallet, busy, save }: { wallet: Wallet; busy: boolean; save: SaveRecords<Wallet> }) {
  const [units, setUnits] = useState('points');
  const valuation = valuationRates(wallet);
  const year = todayUtc().slice(0, 4);
  const visits = wallet.perks.filter(({ date, kind }) => date.startsWith(year) && kind === 'Lounge visit')
    .reduce((total, item) => total + item.uses, 0);
  return <>
    <section aria-label="Rewards balances">
      <h2>Points and rewards balances</h2>
      <p className="muted">Record the balance shown by your issuer. Add earnings or redemptions to keep it current.</p>
      <Entry heading="Change points valuation" action="Save valuation" busy={busy} submit={(fields) => save((current) => ({
        ...current, valuation: {
          cashOut: amount.parse(fields.cashOut?.trim()), pointsUse: amount.parse(fields.pointsUse?.trim()),
        },
      }), 'Points valuation saved.')}>
        <label>Cash-out value (¢ per point or mile)<input name="cashOut" inputMode="decimal" defaultValue={valuation.cashOut} /></label>
        <label>Points-use value (¢ per point or mile)<input name="pointsUse" inputMode="decimal" defaultValue={valuation.pointsUse} /></label>
      </Entry>
      <Entry heading="Add a rewards balance" action="Save rewards balance" busy={busy} submit={(fields) => save((wallet) => ({
        ...wallet, rewards: [...wallet.rewards, startReward({ ...fields, currency: fields.currency || null }, trackerId())],
      }), 'Rewards balance saved.')}>
        <label>Rewards program<input name="name" list="card-reward-programs" placeholder="Choose a program or enter a name" maxLength={100} />
          <datalist id="card-reward-programs">{rewardNames.map((name) => <option key={name} value={name} />)}</datalist>
        </label>
        <label>Reward units<select name="units" value={units} onChange={(event) => setUnits(event.target.value)}>
          <option value="points">Points</option><option value="miles">Miles</option><option value="cash">Cash rewards</option>
        </select></label>
        {units === 'cash' && <label>Currency<input name="currency" defaultValue="USD" maxLength={3} /></label>}
        <label>Current balance<input name="balance" inputMode="decimal" /></label>
        <label>Balance date<input type="date" name="date" defaultValue={todayUtc()} /></label>
      </Entry>
      {wallet.rewards.map((item) => <BalanceDetails key={item.id} label={item.name}
        history={item.history} actions={actions} updateLabel="Update rewards"
        format={(value) => formatReward(value, item)} busy={busy} submit={(fields) => save((current) => ({
          ...current, rewards: current.rewards.map((reward) => reward.id === item.id
            ? { ...reward, history: recordMovement(reward.history, fields) } : reward),
        }), 'Balance updated.')} />)}
    </section>
    <section className="panel" aria-label="Perk usage">
      <h2>Perk usage</h2>
      <p className="muted">Log lounge visits and other perks you used.</p>
      {visits > 0 && <p>{year} lounge visits · <strong>{visits}</strong></p>}
      <Entry heading="Log a perk" action="Save perk usage" busy={busy} submit={(fields) => save((wallet) => ({
        ...wallet, perks: [...wallet.perks, recordPerk(fields, trackerId())].sort((a, b) => b.date.localeCompare(a.date)),
      }), 'Perk usage saved.')}>
        <label>Perk type<select name="kind"><option>Lounge visit</option><option>Other perk</option></select></label>
        <label>Lounge or perk name<input name="name" maxLength={100} /></label>
        <label>Card or program<input name="program" maxLength={140} placeholder="Optional" /></label>
        <label>Date used<input type="date" name="date" defaultValue={todayUtc()} /></label>
        <label>Visits or uses<input type="number" name="uses" defaultValue={1} min={1} max={100} /></label>
        <label>Note<input name="note" maxLength={140} placeholder="Optional" /></label>
      </Entry>
      {wallet.perks.length > 0 && <div className="table" role="region" aria-label="Scrollable perk history" tabIndex={0}>
        <table><thead><tr><th>Date</th><th>Perk</th><th>Card or program</th><th>Uses</th><th>Note</th></tr></thead>
          <tbody>{wallet.perks.map(({ id, date, kind, name, program, uses, note }) => <tr key={id}>
            <td>{date}</td><th scope="row">{name}<div className="muted">{kind}</div></th><td>{program || '—'}</td><td>{uses}</td><td>{note || '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </section>
  </>;
}

export function RewardsView({ state }: { state: ReturnType<typeof useBalanceRecords<Wallet>> }) {
  const { records, busy, notice, error, save } = state;
  return <>
    <BalanceStatus notice={notice} error={error} loaded={Boolean(records)} />
    {records && <Rewards wallet={records} busy={busy} save={save} />}
  </>;
}
