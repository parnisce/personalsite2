import { useEffect, useReducer } from 'react'
import { addDays, parseDate, toDateStr, uid, weekdayIndex } from './store'

// Habits, Journal and Money. Kept in their own localStorage key so they never touch the task
// data, the Supabase sync or the task backups.

export const LIFE_KEY = 'cb-admin-life-v1'

export const AREAS = [
  { id: 'body', label: 'Body', color: '#f08a6c' },
  { id: 'mind', label: 'Mind', color: '#7fa6ff' },
  { id: 'craft', label: 'Craft', color: '#6cc795' },
  { id: 'money', label: 'Money', color: '#4cc2c8' },
  { id: 'rest', label: 'Rest', color: '#9aa6c2' },
]

export const MOODS = [
  { id: 1, label: 'Rough', emoji: '😣' },
  { id: 2, label: 'Low', emoji: '😕' },
  { id: 3, label: 'Okay', emoji: '😐' },
  { id: 4, label: 'Good', emoji: '🙂' },
  { id: 5, label: 'Great', emoji: '😄' },
]

export const JOURNAL_PROMPTS = [
  'What is one thing that went well today?',
  'What drained your energy, and what would you change?',
  'What are you avoiding, and what is the smallest step toward it?',
  'Who or what are you grateful for right now?',
  'What did you learn today?',
  'What does tomorrow need from you?',
]

export const EXPENSE_CATEGORIES = [
  { id: 'rent', label: 'Rent & bills', color: '#7fa6ff' },
  { id: 'food', label: 'Groceries', color: '#6cc795' },
  { id: 'eating', label: 'Eating out', color: '#f08a6c' },
  { id: 'transport', label: 'Transport', color: '#4cc2c8' },
  { id: 'subscriptions', label: 'Subscriptions', color: '#b48cf2' },
  { id: 'software', label: 'Software & tools', color: '#ec87aa' },
  { id: 'health', label: 'Health', color: '#ff8a7a' },
  { id: 'education', label: 'Education', color: '#8fd16a' },
  { id: 'fun', label: 'Fun', color: '#f3b143' },
  { id: 'other', label: 'Other', color: '#9aa6c2' },
]
export const INCOME_CATEGORIES = [
  { id: 'salary', label: 'Salary', color: '#6cc98a' },
  { id: 'freelance', label: 'Freelance', color: '#4cc2c8' },
  { id: 'business', label: 'Business', color: '#7fa6ff' },
  { id: 'gift', label: 'Gift', color: '#ec87aa' },
  { id: 'income', label: 'Other income', color: '#9aa6c2' },
]
export const INCOME_CATEGORY = INCOME_CATEGORIES.at(-1)
export const TRANSFER_CATEGORY = { id: 'transfer', label: 'Transfer', color: '#8aa0b8' }
export const categoryOf = (id) => EXPENSE_CATEGORIES.find((c) => c.id === id) ?? INCOME_CATEGORIES.find((c) => c.id === id) ?? (id === 'transfer' ? TRANSFER_CATEGORY : EXPENSE_CATEGORIES.at(-1))
export const isTransfer = (t) => t.category === 'transfer'

export const ACCOUNT_KINDS = [
  { id: 'bank', label: 'Bank' },
  { id: 'ewallet', label: 'E-wallet (GCash, Maya)' },
  { id: 'cash', label: 'Cash' },
  { id: 'savings', label: 'Savings' },
  { id: 'card', label: 'Credit card' },
]
export const FREQUENCIES = [
  { id: 'once', label: 'Once' },
  { id: 'daily', label: 'Everyday' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'biweekly', label: 'Bi-weekly' },
  { id: 'monthly', label: 'Monthly' },
]
export const frequencyLabel = (id) => FREQUENCIES.find((f) => f.id === id)?.label ?? id

const habit = (name, area, extra = {}) => ({ id: uid(), name, area, time: '', target: 7, createdAt: toDateStr(), archived: false, ...extra })

export function initialLife() {
  return {
    habits: [
      habit('Move for 30 minutes', 'body', { time: 'Morning' }),
      habit('Read 20 pages', 'mind', { time: 'Evening' }),
      habit('Deep work block', 'craft', { time: 'Morning' }),
      habit('Review spending', 'money', { time: 'Evening', target: 3 }),
      habit('Lights out by 23:00', 'rest', { time: 'Evening' }),
    ],
    checks: {}, // { 'YYYY-MM-DD': [habitId, …] }
    journal: [],
    accounts: [{ id: uid(), name: 'Everyday', note: 'Main account', kind: 'bank', opening: 0 }],
    transactions: [],
    recurring: [], // repeating income and bills, posted automatically on their dates
    budgets: {}, // { categoryId: monthlyLimit }
    goals: [],
    currency: '₱',
    v: 2,
  }
}

// ---------------------------------------------------------------- repeating money

// The date after `date` for a weekly, bi-weekly or monthly schedule. Monthly keeps the day it
// started on (the 31st becomes the 28th in February, then the 31st again).
export function nextDate(date, frequency, anchorDay) {
  if (frequency === 'daily') return addDays(date, 1)
  if (frequency === 'weekly') return addDays(date, 7)
  if (frequency === 'biweekly') return addDays(date, 14)
  const d = parseDate(date)
  const daysInNext = new Date(d.getFullYear(), d.getMonth() + 2, 0).getDate()
  return toDateStr(new Date(d.getFullYear(), d.getMonth() + 1, Math.min(anchorDay ?? d.getDate(), daysInNext)))
}

// What a schedule comes to in a typical month.
export const monthlyEquivalent = (amount, frequency) => (frequency === 'daily' ? (amount * 365) / 12 : frequency === 'weekly' ? (amount * 52) / 12 : frequency === 'biweekly' ? (amount * 26) / 12 : amount)

// Posts every occurrence that has come due. Returns the same state when nothing was due.
function runRecurring(state, today) {
  let changed = false
  const posted = []
  const recurring = state.recurring.map((r) => {
    if (!r.active || r.next > today) return r
    let next = r.next
    let guard = 0
    while (next <= today && guard < 800) {
      posted.push({ id: uid(), accountId: r.accountId, date: next, payee: r.payee, category: r.category, amount: r.kind === 'income' ? r.amount : -r.amount, recurringId: r.id })
      next = nextDate(next, r.frequency, r.anchor)
      guard += 1
    }
    changed = true
    return { ...r, next }
  })
  return changed ? { ...state, recurring, transactions: [...posted.reverse(), ...state.transactions] } : state
}

// Occurrences still to come in the next `days` days, soonest first.
export function upcoming(life, today, days = 30) {
  const end = addDays(today, days)
  const list = []
  for (const r of life.recurring) {
    if (!r.active) continue
    let d = r.next
    let guard = 0
    while (d <= end && guard < 40) {
      if (d > today) list.push({ ...r, date: d })
      d = nextDate(d, r.frequency, r.anchor)
      guard += 1
    }
  }
  return list.sort((a, b) => (a.date < b.date ? -1 : 1))
}

// ---------------------------------------------------------------- reducer

function reducer(state, action) {
  switch (action.type) {
    case 'REPLACE':
      return action.state
    case 'HABIT_ADD':
      return { ...state, habits: [...state.habits, action.habit] }
    case 'HABIT_UPDATE':
      return { ...state, habits: state.habits.map((h) => (h.id === action.id ? { ...h, ...action.patch } : h)) }
    case 'HABIT_DELETE':
      return {
        ...state,
        habits: state.habits.filter((h) => h.id !== action.id),
        checks: Object.fromEntries(Object.entries(state.checks).map(([d, ids]) => [d, ids.filter((x) => x !== action.id)])),
      }
    case 'HABIT_TOGGLE': {
      const ids = state.checks[action.date] ?? []
      const next = ids.includes(action.id) ? ids.filter((x) => x !== action.id) : [...ids, action.id]
      return { ...state, checks: { ...state.checks, [action.date]: next } }
    }
    case 'JOURNAL_SAVE': {
      const exists = state.journal.some((e) => e.id === action.entry.id)
      return {
        ...state,
        journal: exists ? state.journal.map((e) => (e.id === action.entry.id ? action.entry : e)) : [action.entry, ...state.journal],
      }
    }
    case 'JOURNAL_DELETE':
      return { ...state, journal: state.journal.filter((e) => e.id !== action.id) }
    case 'JOURNAL_RESTORE':
      return { ...state, journal: [action.entry, ...state.journal].sort((a, b) => (a.date < b.date ? 1 : -1)) }
    case 'ACCOUNT_ADD':
      return { ...state, accounts: [...state.accounts, action.account] }
    case 'ACCOUNT_DELETE':
      return {
        ...state,
        accounts: state.accounts.filter((a) => a.id !== action.id),
        transactions: state.transactions.filter((t) => t.accountId !== action.id),
      }
    case 'TX_ADD':
      return { ...state, transactions: [action.tx, ...state.transactions] }
    case 'TX_DELETE':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) }
    case 'TX_RESTORE':
      return { ...state, transactions: [action.tx, ...state.transactions] }
    case 'TX_UPDATE':
      return { ...state, transactions: state.transactions.map((t) => (t.id === action.tx.id ? action.tx : t)) }
    case 'ACCOUNT_UPDATE':
      return { ...state, accounts: state.accounts.map((a) => (a.id === action.account.id ? { ...a, ...action.account } : a)) }
    case 'TRANSFER_ADD': {
      const { from, to, amount, date, note } = action
      const link = uid()
      const out = { id: uid(), accountId: from, date, payee: note || 'Transfer out', category: 'transfer', amount: -amount, transferId: link }
      const inn = { id: uid(), accountId: to, date, payee: note || 'Transfer in', category: 'transfer', amount, transferId: link }
      return { ...state, transactions: [out, inn, ...state.transactions] }
    }
    case 'RECUR_ADD':
      return runRecurring({ ...state, recurring: [...state.recurring, action.item] }, action.today)
    case 'RECUR_TOGGLE':
      return { ...state, recurring: state.recurring.map((r) => (r.id === action.id ? { ...r, active: !r.active } : r)) }
    case 'RECUR_DELETE':
      return { ...state, recurring: state.recurring.filter((r) => r.id !== action.id) }
    case 'RECUR_RUN':
      return runRecurring(state, action.today)
    case 'BUDGET_SET': {
      const budgets = { ...state.budgets }
      if (action.limit > 0) budgets[action.category] = action.limit
      else delete budgets[action.category]
      return { ...state, budgets }
    }
    case 'GOAL_ADD':
      return { ...state, goals: [...state.goals, action.goal] }
    case 'GOAL_FUND':
      return { ...state, goals: state.goals.map((g) => (g.id === action.id ? { ...g, saved: Math.max(0, g.saved + action.amount) } : g)) }
    case 'GOAL_DELETE':
      return { ...state, goals: state.goals.filter((g) => g.id !== action.id) }
    case 'CURRENCY':
      return { ...state, currency: action.currency }
    default:
      return state
  }
}

// Saved data from before the money tracker was complete: pesos by default, and accounts get a type.
function migrate(state) {
  if (state.v >= 2) return state
  return { ...state, v: 2, currency: !state.currency || state.currency === '$' ? '₱' : state.currency, accounts: (state.accounts ?? []).map((a) => ({ kind: 'bank', ...a })), recurring: state.recurring ?? [] }
}

// Whatever was saved, every list the screens loop over must be a list.
function sanitize(state) {
  const base = initialLife()
  const list = (v, fallback = []) => (Array.isArray(v) ? v.filter(Boolean) : fallback)
  return {
    ...state,
    habits: list(state.habits),
    checks: state.checks && typeof state.checks === 'object' && !Array.isArray(state.checks) ? state.checks : {},
    entries: list(state.entries),
    accounts: list(state.accounts, base.accounts).length ? list(state.accounts) : base.accounts,
    transactions: list(state.transactions),
    goals: list(state.goals),
    recurring: list(state.recurring).filter((r) => r.next && r.frequency && Number.isFinite(Number(r.amount))),
    budgets: state.budgets && typeof state.budgets === 'object' && !Array.isArray(state.budgets) ? state.budgets : {},
    currency: typeof state.currency === 'string' && state.currency ? state.currency : base.currency,
  }
}

function load() {
  try {
    const raw = localStorage.getItem(LIFE_KEY)
    if (raw) return sanitize({ ...initialLife(), ...migrate(JSON.parse(raw) ?? {}) })
  } catch {
    // Fall through to a fresh start.
  }
  return initialLife()
}

export function useLifeStore() {
  const [life, dispatch] = useReducer(reducer, undefined, load)

  useEffect(() => {
    try {
      const json = JSON.stringify(life)
      if (localStorage.getItem(LIFE_KEY) !== json) localStorage.setItem(LIFE_KEY, json)
    } catch {
      // Storage is blocked: the data lasts until the tab closes.
    }
  }, [life])

  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== LIFE_KEY || !e.newValue) return
      try {
        dispatch({ type: 'REPLACE', state: { ...initialLife(), ...JSON.parse(e.newValue) } })
      } catch {
        // Ignore a half-written value.
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return { life, dispatch }
}

// ---------------------------------------------------------------- habit maths

export const activeHabits = (life) => life.habits.filter((h) => !h.archived)
export const isDone = (life, id, date) => (life.checks[date] ?? []).includes(id)

export function doneCount(life, date) {
  const live = new Set(activeHabits(life).map((h) => h.id))
  return (life.checks[date] ?? []).filter((id) => live.has(id)).length
}

// Full day = 80% of the active habits, rounded up (as many as there are, at least one).
export const fullDayAt = (life) => Math.max(1, Math.ceil(activeHabits(life).length * 0.8))

// Consecutive days up to `today` that the habit was done. Today not being ticked yet does not
// break the run: it only counts once it is done.
export function habitStreak(life, id, today) {
  let day = isDone(life, id, today) ? today : addDays(today, -1)
  let n = 0
  while (isDone(life, id, day)) {
    n += 1
    day = addDays(day, -1)
  }
  return n
}

// Consecutive "full" days (80% of habits ticked) ending today or yesterday.
export function dayStreak(life, today) {
  const need = fullDayAt(life)
  let day = doneCount(life, today) >= need ? today : addDays(today, -1)
  let n = 0
  while (doneCount(life, day) >= need) {
    n += 1
    day = addDays(day, -1)
  }
  return n
}

export function bestStreak(life, id) {
  const days = Object.keys(life.checks)
    .filter((d) => life.checks[d].includes(id))
    .sort()
  let best = 0
  let run = 0
  let prev = null
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export function habitRate(life, id, today, span = 28) {
  let n = 0
  for (let i = 0; i < span; i += 1) if (isDone(life, id, addDays(today, -i))) n += 1
  return Math.round((n / span) * 100)
}

export const lastDays = (today, n) => Array.from({ length: n }, (_, i) => addDays(today, i - (n - 1)))
export { weekdayIndex }

// ---------------------------------------------------------------- journal maths

export function journalStreak(life, today) {
  const dates = new Set(life.journal.map((e) => e.date))
  let day = dates.has(today) ? today : addDays(today, -1)
  let n = 0
  while (dates.has(day)) {
    n += 1
    day = addDays(day, -1)
  }
  return n
}

export const wordCount = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0)

// ---------------------------------------------------------------- money maths

export const monthOf = (date) => date.slice(0, 7)

export function accountBalance(life, account) {
  return life.transactions.filter((t) => t.accountId === account.id).reduce((sum, t) => sum + t.amount, Number(account.opening) || 0)
}

export const totalBalance = (life) => life.accounts.reduce((sum, a) => sum + accountBalance(life, a), 0)

export function monthTotals(life, month) {
  let income = 0
  let spent = 0
  for (const t of life.transactions) {
    if (monthOf(t.date) !== month || isTransfer(t)) continue
    if (t.amount > 0) income += t.amount
    else spent += -t.amount
  }
  return { income, spent }
}

export function spendByCategory(life, month) {
  const map = {}
  for (const t of life.transactions) {
    if (t.amount >= 0 || monthOf(t.date) !== month || isTransfer(t)) continue
    map[t.category] = (map[t.category] ?? 0) + -t.amount
  }
  return map
}

// The last `n` months as 'YYYY-MM', oldest first.
export function lastMonths(today, n) {
  const [y, m] = today.split('-').map(Number)
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, m - 1 - (n - 1 - i), 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

export function formatMoney(value, currency = '₱', { sign = false } = {}) {
  const abs = Math.abs(value)
  const text = abs.toLocaleString('en-US', { minimumFractionDigits: abs % 1 ? 2 : 0, maximumFractionDigits: 2 })
  const prefix = value < 0 ? '−' : sign && value > 0 ? '+' : ''
  return `${prefix}${currency}${text}`
}

export const monthName = (month, style = 'long') => new Date(`${month}-01T12:00:00`).toLocaleDateString('en-GB', { month: style })

// A spreadsheet-friendly export of the given movements.
export function toCsv(life, transactions) {
  const name = (id) => life.accounts.find((a) => a.id === id)?.name ?? ''
  const cell = (v) => `"${String(v).replace(/"/g, '""')}"`
  const rows = [['Date', 'Payee', 'Category', 'Account', 'Amount']].concat(
    [...transactions].sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => [t.date, t.payee, categoryOf(t.category).label, name(t.accountId), t.amount.toFixed(2)]),
  )
  return rows.map((r) => r.map(cell).join(',')).join('\n')
}
