import { useState } from 'react';

const monthNames = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2000, month, 1)));

export function AnniversarySetting({ stored, busy, save }: {
  stored?: string; busy: boolean; save: (date: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(!stored);
  const [month, setMonth] = useState(stored?.slice(5, 7) ?? '');
  const [day, setDay] = useState(stored?.slice(8, 10) ?? '');
  const days = month ? new Date(Date.UTC(2000, Number(month), 0)).getUTCDate() : 31;
  return <div className="card-anniversary">
    {editing ? <>
      <div className="card-anniversary-intro"><h3>Card anniversary</h3>
        <p className="muted">Use the month and day your issuer resets anniversary-year benefits.</p></div>
      <div className="toolbar">
        <label>Anniversary month<select value={month} onChange={(event) => {
          setMonth(event.target.value);
          setDay('');
        }}>
          <option value="">Month</option>
          {monthNames.map((name, index) => <option key={name} value={String(index + 1).padStart(2, '0')}>{name}</option>)}
        </select></label>
        <label>Anniversary day<select value={day} onChange={(event) => setDay(event.target.value)}>
          <option value="">Day</option>
          {Array.from({ length: days }, (_, index) => <option key={index + 1} value={String(index + 1).padStart(2, '0')}>{index + 1}</option>)}
        </select></label>
        <button type="button" className="primary" disabled={busy || !month || !day} onClick={async () => {
          if (await save(`2000-${month}-${day}`)) setEditing(false);
        }}>Save anniversary</button>
        {stored && <button type="button" disabled={busy} onClick={() => {
          setMonth(stored.slice(5, 7));
          setDay(stored.slice(8, 10));
          setEditing(false);
        }}>Cancel</button>}
      </div>
    </> : <div className="toolbar">
      <p>Card anniversary · <strong>{monthNames[Number(stored?.slice(5, 7)) - 1]} {Number(stored?.slice(8, 10))}</strong></p>
      <button type="button" disabled={busy} onClick={() => {
        setMonth(stored?.slice(5, 7) ?? '');
        setDay(stored?.slice(8, 10) ?? '');
        setEditing(true);
      }}>Change anniversary</button>
    </div>}
  </div>;
}
