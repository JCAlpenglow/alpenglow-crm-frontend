import React, { useState, useEffect, useCallback } from 'react';
import {
  SUB_TYPES, INVESTOR_TYPES, CHANNELS, CLASSES, APPROVERS,
  stepNeeded, progressOf, sideLetterTerms, businessDaysBefore, isArchived,
  getSubscriptions, getSteps, getHistory, updateSubscription, updateStep,
} from '../lib/subscriptionData';

// ── Subscription Process page ───────────────────────────────────
// Never store Social Security, tax ID, ID or bank account numbers here,
// and never upload investor documents. Documents stay in SharePoint and with EFSI.

const FONT = "'Eina 03', Outfit, 'Helvetica Neue', Arial, sans-serif";
const C = {
  midnight: '#05081C', flame: '#FA4536', flameDeep: '#CC2C1D', white: '#FFFFFF',
  surfaceAlt: '#F3F3F5', ink: '#05081C', inkMuted: '#555B66', hairline: '#DCDDE2',
};
const btn = { fontFamily: FONT, fontSize: 13, fontWeight: 500, padding: '8px 14px', borderRadius: 0, cursor: 'pointer', border: `1px solid ${C.hairline}`, background: C.white, color: C.ink, whiteSpace: 'nowrap', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6 };
const btnP = { ...btn, fontWeight: 600, border: `1px solid ${C.midnight}`, background: C.midnight, color: C.white };
const link = { fontFamily: FONT, fontSize: 12, background: 'none', border: 'none', padding: '4px 0', color: C.inkMuted, textDecoration: 'underline', cursor: 'pointer' };
const inp = { fontFamily: FONT, fontSize: 13, padding: '8px 10px', border: `1px solid ${C.hairline}`, borderRadius: 0, background: C.white, color: C.ink, width: '100%', boxSizing: 'border-box' };
const lbl = { fontSize: 12, fontWeight: 500, color: C.inkMuted, marginBottom: 4, display: 'block' };
const card = { background: C.white, border: `1px solid ${C.hairline}`, padding: 18, marginBottom: 14 };
const h2 = { fontSize: 16, fontWeight: 600, margin: '0 0 12px', color: C.ink };
const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 };
const th = { textAlign: 'left', fontSize: 12, fontWeight: 600, color: C.inkMuted, padding: '8px 12px', borderBottom: `1px solid ${C.hairline}`, whiteSpace: 'nowrap' };
const td = { padding: '10px 12px', borderBottom: `1px solid ${C.hairline}`, fontSize: 13, verticalAlign: 'middle' };

const money = (n) => (n || n === 0) ? Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: Number(n) % 1 ? 2 : 0 }) : '';
const day = (s) => {
  if (!s) return '';
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};
const stamp = (s) => s ? new Date(s).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
const label = (list, id) => (list.find(x => x.id === id) || {}).lb || '';
const safeLink = (u) => /^https:\/\//i.test(u || '') ? u : null;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export default function Subscriptions({ openId, onOpen, contacts, onStart, onNewInvestor, showToast }) {
  const [adding, setAdding] = useState(false);
  const [subs, setSubs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState('open');
  const [pickContact, setPickContact] = useState('');

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setFailed(false);
      setSubs(await getSubscriptions() || []);
    } catch (e) {
      console.error(e);
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (openId) setAdding(false); else load(); }, [openId, load]);

  if (openId) return <SubscriptionDetail key={openId} id={openId} onBack={() => onOpen(null)} showToast={showToast} />;

  const groups = {
    open: subs.filter(s => s.status === 'open'),
    closed: subs.filter(s => s.status !== 'open' && !isArchived(s)),
    archive: subs.filter(s => isArchived(s)),
  };
  const rows = groups[tab];

  return (
    <div style={{ padding: 20, width: '100%', boxSizing: 'border-box', maxWidth: 1200, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12, marginBottom: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>Subscription process</h1>
          <div style={{ fontSize: 13, color: C.inkMuted, marginTop: 4 }}>One record per investment, new or follow-on</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select style={{ ...inp, width: 240 }} aria-label="Contact for the new subscription" value={pickContact} onChange={e => setPickContact(e.target.value)}>
            <option value="">Choose a contact…</option>
            {contacts.filter(c => c.contact_type === 'investor').sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '')).map(c => (
              <option key={c.id} value={c.id}>{c.full_name}{c.firm ? ` (${c.firm})` : ''}</option>
            ))}
          </select>
          <button style={{ ...btnP, opacity: pickContact ? 1 : 0.5 }} disabled={!pickContact}
            onClick={() => { const c = contacts.find(x => x.id === pickContact); setPickContact(''); onStart(c); }}>Start subscription</button>
          <button style={btn} aria-expanded={adding} onClick={() => setAdding(v => !v)}>New investor</button>
        </div>
      </div>

      {adding && <NewInvestor onCreate={onNewInvestor} onStart={onStart} onClose={() => setAdding(false)} />}

      <div style={{ display: 'flex', marginBottom: 12, flexWrap: 'wrap' }} role="group" aria-label="Show">
        {[['open', 'Open'], ['closed', 'Closed'], ['archive', 'Archive']].map(([k, t]) => (
          <button key={k} aria-pressed={tab === k} style={tab === k ? btnP : btn} onClick={() => setTab(k)}>{t} ({groups[k].length})</button>
        ))}
      </div>

      <div style={{ ...card, padding: 0, overflowX: 'auto' }}>
        {loading ? <div style={{ padding: 24, color: C.inkMuted, fontSize: 13 }}>Loading subscriptions…</div>
          : failed ? <div style={{ padding: 24, fontSize: 13 }}>Couldn’t load subscriptions. <button style={link} onClick={load}>Try again</button></div>
          : rows.length === 0 ? <div style={{ padding: 24, color: C.inkMuted, fontSize: 13 }}>{tab === 'open' ? 'No open subscriptions. Choose a contact above, or add a new investor.' : 'Nothing here yet.'}</div>
          : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
              <thead><tr>{['Investor', 'Type', 'Class', 'Amount', 'Subscription date', 'Documents due', 'Progress'].map(t => <th key={t} style={th}>{t}</th>)}</tr></thead>
              <tbody>
                {rows.map(s => {
                  const p = progressOf(s, s.subscription_steps || []);
                  const due = businessDaysBefore(s.subscription_date, 5);
                  const late = s.status === 'open' && due && due < today() && (s.subscription_steps || []).some(x => x.status === 'open' && stepNeeded(x.rule, s) === 'yes');
                  return (
                    <tr key={s.id} className="ag-row" style={{ cursor: 'pointer' }} onClick={() => onOpen(s.id)}>
                      <td style={td}><button style={{ ...link, fontSize: 13, fontWeight: 600, color: C.ink, textDecoration: 'none' }}>{s.investor_name}</button></td>
                      <td style={td}>{label(SUB_TYPES, s.subscription_type)}</td>
                      <td style={td}>{label(CLASSES, s.share_class)}</td>
                      <td style={td}>{money(s.amount)}</td>
                      <td style={td}>{day(s.subscription_date)}</td>
                      <td style={{ ...td, color: late ? C.flameDeep : C.ink, fontWeight: late ? 600 : 400 }}>{day(due)}{late ? ' (past)' : ''}</td>
                      <td style={td}>{s.status === 'withdrawn' ? 'Withdrawn' : p.undecided ? 'Details needed' : `${p.finished} of ${p.required}`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
      </div>
    </div>
  );
}

// Starts a subscription for someone who isn't a contact yet.
function NewInvestor({ onCreate, onStart, onClose }) {
  const [f, setF] = useState({ name: '', email: '', phone: '' });
  const [matches, setMatches] = useState([]);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => { setF(p => ({ ...p, [k]: e.target.value })); setMatches([]); };
  const run = async (work) => { setBusy(true); try { return await work(); } finally { setBusy(false); } };
  const submit = (createAnyway) => run(async () => setMatches(await onCreate(f, createAnyway) || []));

  return (
    <form style={card} onSubmit={e => { e.preventDefault(); if (f.name.trim() && !busy) submit(false); }}>
      <h2 style={h2}>New investor</h2>
      <div style={grid}>
        <label><span style={lbl}>Full name</span><input style={inp} autoFocus required value={f.name} onChange={set('name')} /></label>
        <label><span style={lbl}>Email (optional)</span><input style={inp} type="email" value={f.email} onChange={set('email')} /></label>
        <label><span style={lbl}>Phone (optional)</span><input style={inp} type="tel" value={f.phone} onChange={set('phone')} /></label>
      </div>
      {matches.length > 0 && (
        <div role="alert" style={{ borderLeft: `3px solid ${C.flame}`, background: C.surfaceAlt, padding: '10px 14px', marginTop: 14 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>This may already be a contact</div>
          {matches.map(c => (
            <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '4px 0', fontSize: 13 }}>
              <span>{[c.full_name, c.firm, c.email].filter(Boolean).join(', ')}</span>
              <button type="button" style={btn} disabled={busy} onClick={() => run(() => onStart(c))}>Use this contact</button>
            </div>
          ))}
          <button type="button" style={link} disabled={busy} onClick={() => submit(true)}>Different person: add as a new contact</button>
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        <button type="submit" style={{ ...btnP, opacity: f.name.trim() && !busy ? 1 : 0.5 }} disabled={!f.name.trim() || busy}>{busy ? 'Working…' : 'Add and start subscription'}</button>
        <button type="button" style={btn} onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

// Text box that saves when you leave it.
function TextField({ title, value, onSave, disabled, type = 'text', placeholder, multiline }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => { setV(value ?? ''); }, [value]);
  const save = async () => {
    if (String(v).trim() === String(value ?? '')) return;
    const ok = await onSave(String(v).trim() || null);
    if (!ok) setV(value ?? '');
  };
  const props = { value: v, disabled, placeholder, onChange: e => setV(e.target.value), onBlur: save };
  return (
    <label style={{ display: 'block' }}>
      <span style={lbl}>{title}</span>
      {multiline ? <textarea style={{ ...inp, minHeight: 60, resize: 'vertical' }} {...props} /> : <input style={inp} type={type} {...props} />}
    </label>
  );
}

function Choice({ title, value, options, onSave, disabled }) {
  return (
    <label style={{ display: 'block' }}>
      <span style={lbl}>{title}</span>
      <select style={{ ...inp, background: value ? C.white : 'rgba(250,69,54,0.07)' }} value={value ?? ''} disabled={disabled} onChange={e => onSave(e.target.value || null)}>
        <option value="">Choose…</option>
        {options.map(o => <option key={o.id} value={o.id}>{o.lb}</option>)}
      </select>
    </label>
  );
}

function SubscriptionDetail({ id, onBack, showToast }) {
  const [sub, setSub] = useState(null);
  const [steps, setSteps] = useState([]);
  const [failed, setFailed] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [history, setHistory] = useState(null);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    try {
      setFailed(false);
      const [all, st] = await Promise.all([getSubscriptions(), getSteps(id)]);
      const found = (all || []).find(s => s.id === id);
      if (!found) throw new Error('not found');
      setSub(found);
      setSteps(st || []);
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (failed) return <div style={{ padding: 24, fontSize: 13 }}>Couldn’t load this subscription. <button style={link} onClick={load}>Try again</button> or <button style={link} onClick={onBack}>go back</button>.</div>;
  if (!sub) return <div style={{ padding: 24, fontSize: 13, color: C.inkMuted }}>Loading…</div>;

  const locked = sub.status !== 'open';
  const archived = isArchived(sub);

  const save = async (fields) => {
    try {
      const updated = await updateSubscription(id, fields);
      setSub(prev => ({ ...prev, ...updated }));
      setHistory(null);
      return true;
    } catch (e) {
      console.error(e);
      showToast('Couldn’t save that change. Try again.');
      return false;
    }
  };
  const saveStep = async (step, fields) => {
    setBusy(step.id);
    try {
      const updated = await updateStep(step.id, fields);
      setSteps(prev => prev.map(x => x.id === step.id ? updated : x));
      setHistory(null);
      return true;
    } catch (e) {
      console.error(e);
      showToast('Couldn’t save that step. Try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const toggle = (step) => {
    if (step.status === 'open' && ['wire', 'funds_received'].includes(step.step_key)) {
      const kyc = steps.find(x => x.step_key === 'kyc_cleared');
      if (kyc && kyc.status !== 'done' && !window.confirm('EFSI has not cleared KYC yet, and nothing should be invested until it does. Mark this step done anyway?')) return;
    }
    if (step.status !== 'open' && !window.confirm('Mark this step as not done? The original entry stays in the history.')) return;
    saveStep(step, { status: step.status === 'open' ? 'done' : 'open' });
  };
  const skip = (step) => {
    const reason = window.prompt(`Why is "${step.task}" being skipped? The reason stays on the record.`);
    if (reason && reason.trim()) saveStep(step, { status: 'skipped', skip_reason: reason.trim() });
  };
  const addNote = (step) => {
    const text = window.prompt('Note for this step. Do not enter ID, tax or account numbers.', step.notes || '');
    if (text !== null) saveStep(step, { notes: text.trim() || null });
  };

  const p = progressOf(sub, steps);
  const terms = sideLetterTerms(sub);
  const docsDue = businessDaysBefore(sub.subscription_date, 5);
  const fundsDue = businessDaysBefore(sub.subscription_date, 2);
  const approved = Boolean(sub.approved_by && sub.approved_on);
  const canComplete = !p.undecided && p.required > 0 && p.finished === p.required && approved;

  const setStatus = async (status) => {
    const text = {
      complete: 'Mark this subscription complete? It will be locked, and you can reopen it if needed.',
      withdrawn: 'Close this record as withdrawn? It will be kept, not deleted.',
      open: 'Reopen this record? This is noted in the history.',
    }[status];
    if (window.confirm(text)) await save({ status });
  };

  const approvalMail = () => {
    const subject = `Approval requested: ${sub.investor_name} subscription`;
    const body = [
      'Efren and Jarrod,', '',
      'Please review this subscription. Either of you can approve by replying "Approved" to this email.', '',
      `Investor: ${sub.investor_name}`,
      `Type: ${label(SUB_TYPES, sub.subscription_type) || 'Not set'}`,
      `Class: ${label(CLASSES, sub.share_class) || 'Not set'}`,
      `Amount: ${money(sub.amount) || 'Not set'}`,
      `Subscription date: ${day(sub.subscription_date) || 'Not set'}`,
      `Checklist: ${p.finished} of ${p.required} required steps done`, '',
      'Details are on the Subscription Process page in the CRM.',
    ].join('\r\n');
    return `mailto:${APPROVERS.map(a => a.email).join(',')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const sections = [];
  steps.forEach(x => {
    const need = stepNeeded(x.rule, sub);
    if (need === 'no' && x.status === 'open' && !showAll) return;
    let s = sections.find(y => y.name === x.section);
    if (!s) { s = { name: x.section, items: [] }; sections.push(s); }
    s.items.push({ ...x, need });
  });

  return (
    <div style={{ padding: 20, width: '100%', boxSizing: 'border-box', maxWidth: 1040, margin: '0 auto' }}>
      <button style={link} onClick={onBack}>Back to all subscriptions</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12, margin: '8px 0 16px' }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 700, margin: 0 }}>{sub.investor_name}</h1>
          <div style={{ fontSize: 13, color: C.inkMuted, marginTop: 4 }}>
            {p.undecided ? 'Fill in the shaded fields to see the full list of steps' : `${p.finished} of ${p.required} required steps done`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!locked && <button style={btn} onClick={() => setStatus('withdrawn')}>Withdraw</button>}
          {!locked && <button style={{ ...btnP, opacity: canComplete ? 1 : 0.5 }} disabled={!canComplete} title={canComplete ? '' : 'Finish every required step and record the approval first'} onClick={() => setStatus('complete')}>Mark complete</button>}
          {locked && !archived && <button style={btn} onClick={() => setStatus('open')}>Reopen</button>}
        </div>
      </div>

      {locked && (
        <div style={{ ...card, borderLeft: `3px solid ${C.midnight}`, fontSize: 13 }}>
          {archived ? 'Archived. ' : ''}{sub.status === 'complete' ? 'Completed' : 'Withdrawn'} {stamp(sub.closed_at)}. This record is read-only.
        </div>
      )}

      <section style={card}>
        <h2 style={h2}>Investment details</h2>
        <div style={grid}>
          <TextField title="Investor legal name" value={sub.investor_name} disabled={locked} onSave={v => { if (!v) { showToast('Investor name is required'); return false; } return save({ investor_name: v }); }} />
          <TextField title="Street address" value={sub.street} disabled={locked} onSave={v => save({ street: v })} />
          <TextField title="City, state, zip" value={sub.city_state_zip} disabled={locked} onSave={v => save({ city_state_zip: v })} />
          <Choice title="New or follow-on" value={sub.subscription_type} options={SUB_TYPES} disabled={locked} onSave={v => save({ subscription_type: v })} />
          <Choice title="Investor type" value={sub.investor_type} options={INVESTOR_TYPES} disabled={locked} onSave={v => save({ investor_type: v })} />
          <Choice title="Channel" value={sub.channel} options={CHANNELS} disabled={locked} onSave={v => save({ channel: v })} />
          <Choice title="Class" value={sub.share_class} options={CLASSES} disabled={locked} onSave={v => save({ share_class: v })} />
          <TextField title="Subscription amount ($)" type="text" value={sub.amount} disabled={locked} onSave={v => {
            const n = v === null ? null : Number(String(v).replace(/[$,\s]/g, ''));
            if (n !== null && !(n > 0)) { showToast('Enter the amount as a number, like 250000'); return false; }
            return save({ amount: n });
          }} />
          <TextField title="Subscription date (1st of the month)" type="date" value={sub.subscription_date} disabled={locked} onSave={v => save({ subscription_date: v })} />
          {sub.share_class === 'P' && (
            <Choice title="In the first $25MM?" value={sub.in_first_25mm === null || sub.in_first_25mm === undefined ? null : sub.in_first_25mm ? 'yes' : 'no'} options={[{ id: 'yes', lb: 'Yes' }, { id: 'no', lb: 'No' }]} disabled={locked}
              onSave={v => save({ in_first_25mm: v === null ? null : v === 'yes' })} />
          )}
        </div>
        {(docsDue || terms) && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 32px', marginTop: 16, paddingTop: 14, borderTop: `1px solid ${C.hairline}` }}>
            {[
              docsDue && ['Documents due', day(docsDue)],
              fundsDue && ['Funds due', day(fundsDue)],
              terms && ['Side letter contribution', money(terms.contribution)],
              terms && ['Side letter revenue share', `${terms.percent}%`],
              terms && ['Side letter minimum capital', money(terms.minimum)],
            ].filter(Boolean).map(([t, v]) => (
              <div key={t}><div style={{ fontSize: 12, color: C.inkMuted }}>{t}</div><div style={{ fontSize: 15, fontWeight: 600 }}>{v}</div></div>
            ))}
          </div>
        )}
      </section>

      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
          <h2 style={h2}>Checklist</h2>
          <button style={link} onClick={() => setShowAll(v => !v)}>{showAll ? 'Hide steps that don’t apply' : 'Show steps that don’t apply'}</button>
        </div>
        {sections.map(s => (
          <div key={s.name} style={{ marginBottom: 14 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, background: C.surfaceAlt, padding: '8px 10px', margin: 0 }}>{s.name}</h3>
            {s.items.map(x => {
              const off = x.need === 'no';
              return (
                <div key={x.id} style={{ display: 'flex', gap: 12, padding: '10px', borderBottom: `1px solid ${C.hairline}`, opacity: off ? 0.55 : 1 }}>
                  <input type="checkbox" aria-label={x.task} checked={x.status !== 'open'} disabled={locked || busy === x.id || (off && x.status === 'open')} onChange={() => toggle(x)}
                    style={{ width: 20, height: 20, marginTop: 1, accentColor: C.midnight, flexShrink: 0, cursor: locked ? 'default' : 'pointer' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{x.task}
                      {x.need === 'pick' && <span style={{ fontWeight: 400, fontSize: 12, color: C.flameDeep }}> (depends on the details above)</span>}
                      {off && <span style={{ fontWeight: 400, fontSize: 12, color: C.inkMuted }}> (doesn’t apply)</span>}
                    </div>
                    {x.document && <div style={{ fontSize: 12.5, color: C.inkMuted, lineHeight: 1.45, marginTop: 2 }}>{x.document}</div>}
                    <div style={{ fontSize: 12, color: C.inkMuted, marginTop: 3 }}>{x.responsible}</div>
                    {x.status !== 'open' && (
                      <div style={{ fontSize: 12, marginTop: 4, color: x.status === 'skipped' ? C.flameDeep : C.ink }}>
                        {x.status === 'skipped' ? `Skipped by ${x.completed_by_name || 'Unknown'}, ${stamp(x.completed_at)}: ${x.skip_reason}` : `Done by ${x.completed_by_name || 'Unknown'}, ${stamp(x.completed_at)}`}
                      </div>
                    )}
                    {x.notes && <div style={{ fontSize: 12.5, marginTop: 4, whiteSpace: 'pre-wrap' }}>Note: {x.notes}</div>}
                    {!locked && !off && (
                      <div style={{ display: 'flex', gap: 14, marginTop: 2 }}>
                        <button style={link} onClick={() => addNote(x)}>{x.notes ? 'Edit note' : 'Add note'}</button>
                        {x.status === 'open' && <button style={link} onClick={() => skip(x)}>Skip with a reason</button>}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </section>

      <section style={card}>
        <h2 style={h2}>Approval</h2>
        <p style={{ fontSize: 13, color: C.inkMuted, margin: '0 0 12px', lineHeight: 1.5 }}>
          Efren or Jarrod approves by email. Save the reply in the LP’s SharePoint folder, then record it here.
        </p>
        <div style={grid}>
          <Choice title="Approved by" value={sub.approved_by} options={APPROVERS.map(a => ({ id: a.name, lb: a.name }))} disabled={locked} onSave={v => save({ approved_by: v })} />
          <TextField title="Approved on" type="date" value={sub.approved_on} disabled={locked} onSave={v => save({ approved_on: v })} />
          <TextField title="Link to the saved approval email" value={sub.approval_link} placeholder="https://" disabled={locked} onSave={v => { if (v && !safeLink(v)) { showToast('Links must start with https://'); return false; } return save({ approval_link: v }); }} />
        </div>
        <div style={{ display: 'flex', gap: 14, marginTop: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {!locked && <a style={btn} href={approvalMail()}>Email approval request</a>}
          {safeLink(sub.approval_link) && <a style={link} href={sub.approval_link} target="_blank" rel="noopener noreferrer">Open the approval email</a>}
        </div>
      </section>

      <section style={card}>
        <h2 style={h2}>Files and notes</h2>
        <TextField title="Link to the LP’s SharePoint folder" value={sub.folder_link} placeholder="https://" disabled={locked} onSave={v => { if (v && !safeLink(v)) { showToast('Links must start with https://'); return false; } return save({ folder_link: v }); }} />
        {safeLink(sub.folder_link) && <a style={link} href={sub.folder_link} target="_blank" rel="noopener noreferrer">Open the folder</a>}
        <div style={{ height: 12 }} />
        <TextField title="Notes (never enter Social Security, ID or bank account numbers)" multiline value={sub.notes} disabled={locked} onSave={v => save({ notes: v })} />
      </section>

      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 style={{ ...h2, margin: 0 }}>History</h2>
          <button style={link} onClick={async () => {
            if (history) { setHistory(null); return; }
            try { setHistory(await getHistory(id) || []); } catch (e) { showToast('Couldn’t load the history. Try again.'); }
          }}>{history ? 'Hide' : 'Show'}</button>
        </div>
        {history && history.map(h => (
          <div key={h.id} style={{ fontSize: 12.5, padding: '7px 0', borderBottom: `1px solid ${C.hairline}` }}>
            <strong>{h.item}</strong>: {h.action === 'open' ? 'marked not done' : h.action}
            {h.item === 'Record' && h.action === 'changed' && ` (${Object.keys(h.new_values || {}).map(k => k.replace(/_/g, ' ')).join(', ')})`}
            <span style={{ color: C.inkMuted }}> by {h.changed_by_name || 'Unknown'}, {stamp(h.changed_at)}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
