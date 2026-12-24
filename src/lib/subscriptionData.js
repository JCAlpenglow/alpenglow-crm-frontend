import { pipelineDb } from './supabase';

// ── Choices ──────────────────────────────────────────────────
export const SUB_TYPES = [
  { id: 'new', lb: 'New' },
  { id: 'follow_on', lb: 'Follow-on' },
];
export const INVESTOR_TYPES = [
  { id: 'individual', lb: 'Individual or joint' },
  { id: 'retirement', lb: 'Retirement account' },
  { id: 'trust', lb: 'Trust' },
  { id: 'company', lb: 'Company or partnership' },
  { id: 'benefit_plan', lb: 'Employee benefit plan' },
];
export const CHANNELS = [
  { id: 'manual', lb: 'Manual' },
  { id: 'fundviews', lb: 'Fundviews E-docs' },
  { id: 'equity_trust', lb: 'Equity Trust' },
];
export const CLASSES = [
  { id: 'A', lb: 'Class A' },
  { id: 'P', lb: 'Class P' },
];
export const APPROVERS = [
  { name: 'Efren Cleofe', email: 'ecleofe@a-glowcap.com' },
  { name: 'Jarrod Dean', email: 'jdean@a-glowcap.com' },
];

// ── Which steps apply ────────────────────────────────────────
// Returns 'yes', 'no', or 'pick' when a header field is still needed to decide.
export function stepNeeded(rule, s) {
  const isNew = s.subscription_type === 'new';
  const newAnd = (type) => {
    if (!s.subscription_type || !s.investor_type) return 'pick';
    return isNew && s.investor_type === type ? 'yes' : 'no';
  };
  switch (rule) {
    case 'new': return !s.subscription_type ? 'pick' : isNew ? 'yes' : 'no';
    case 'follow_on': return !s.subscription_type ? 'pick' : isNew ? 'no' : 'yes';
    case 'equity_trust': return !s.channel ? 'pick' : s.channel === 'equity_trust' ? 'yes' : 'no';
    case 'retirement': return !s.investor_type ? 'pick' : s.investor_type === 'retirement' ? 'yes' : 'no';
    case 'new_trust': return newAnd('trust');
    case 'new_company': return newAnd('company');
    case 'new_benefit_plan': return newAnd('benefit_plan');
    case 'class_p': return !s.share_class ? 'pick' : s.share_class === 'P' ? 'yes' : 'no';
    case 'side_letter':
      if (!s.share_class) return 'pick';
      if (s.share_class !== 'P') return 'no';
      if (s.in_first_25mm === null || s.in_first_25mm === undefined) return 'pick';
      return s.in_first_25mm ? 'yes' : 'no';
    default: return 'yes'; // 'always', and any rule this version doesn't know
  }
}

export function progressOf(sub, steps) {
  const required = steps.filter(x => stepNeeded(x.rule, sub) === 'yes');
  const finished = required.filter(x => x.status !== 'open');
  return {
    required: required.length,
    finished: finished.length,
    undecided: steps.some(x => stepNeeded(x.rule, sub) === 'pick'),
  };
}

// ── Side letter: 1% per $5MM, 75% minimum capital ────────────
export function sideLetterTerms(s) {
  if (s.share_class !== 'P' || !s.in_first_25mm) return null;
  const contribution = Number(s.side_letter_contribution || s.amount || 0);
  if (!contribution) return null;
  return {
    contribution,
    percent: Math.round((contribution / 5000000) * 1e7) / 1e7,
    minimum: Math.round(contribution * 75) / 100,
  };
}

// ── Deadlines, skipping weekends and Federal Reserve holidays ─
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const nthMonday = (y, m, n) => new Date(y, m, 1 + ((8 - new Date(y, m, 1).getDay()) % 7) + (n - 1) * 7);
const lastMonday = (y, m) => { const d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };

export function bankHolidays(y) {
  const thanksgiving = new Date(y, 10, 1 + ((11 - new Date(y, 10, 1).getDay()) % 7) + 21);
  const fixed = [[0, 1], [5, 19], [6, 4], [10, 11], [11, 25]].map(([m, d]) => {
    const x = new Date(y, m, d);
    if (x.getDay() === 0) x.setDate(x.getDate() + 1); // Sunday moves to Monday; Saturday is not moved
    return x;
  });
  return new Set([
    ...fixed, nthMonday(y, 0, 3), nthMonday(y, 1, 3), lastMonday(y, 4),
    nthMonday(y, 8, 1), nthMonday(y, 9, 2), thanksgiving,
  ].map(iso));
}

export function businessDaysBefore(dateStr, days) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const x = new Date(y, m - 1, d);
  let left = days;
  while (left > 0) {
    x.setDate(x.getDate() - 1);
    const weekend = x.getDay() === 0 || x.getDay() === 6;
    if (!weekend && !bankHolidays(x.getFullYear()).has(iso(x))) left -= 1;
  }
  return iso(x);
}

// Moves to the archive two years after the end of the year the record closed.
export function isArchived(sub, now = new Date()) {
  if (!sub.closed_at) return false;
  return now >= new Date(Date.UTC(new Date(sub.closed_at).getUTCFullYear() + 3, 0, 1));
}

// ── Database calls ───────────────────────────────────────────
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

export const getSubscriptions = () => run(
  pipelineDb.from('subscriptions')
    .select('*, subscription_steps(rule, status)')
    .order('created_at', { ascending: false })
);

export const getSteps = (subscriptionId) => run(
  pipelineDb.from('subscription_steps').select('*')
    .eq('subscription_id', subscriptionId).order('sort_order')
);

export const getHistory = (subscriptionId) => run(
  pipelineDb.from('subscription_history').select('*')
    .eq('subscription_id', subscriptionId)
    .order('id', { ascending: false }).limit(200)
);

export const createSubscription = (fields) => run(
  pipelineDb.from('subscriptions').insert([fields]).select().single()
);

export const updateSubscription = (id, fields) => run(
  pipelineDb.from('subscriptions').update(fields).eq('id', id).select().single()
);

export const updateStep = (id, fields) => run(
  pipelineDb.from('subscription_steps').update(fields).eq('id', id).select().single()
);
