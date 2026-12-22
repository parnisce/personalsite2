import { useId, useMemo, useState } from 'react'
import { TbArrowDownLeft, TbArrowUpRight, TbPlus, TbSearch, TbTarget, TbTrash, TbWallet } from 'react-icons/tb'
import { CountUp, Empty, PageHead, Pills } from './cairn-ui'
import { useAdmin } from './ctx'
import Modal from './Modal'
import {
  EXPENSE_CATEGORIES,
  accountBalance,
  categoryOf,
  formatMoney,
  lastMonths,
  monthName,
  monthOf,
  monthTotals,
  spendByCategory,
  totalBalance,
} from './life'
import { parseDate, shortDate, uid } from './store'

const CURRENCIES = ['$', '€', '£', '₱', '¥', '₹', 'A$', 'C$']
const num = (text) => {
  const n = Number(String(text).replace(/,/g, ''))
  return Number.isFinite(n) ? n : NaN
}

// ---------------------------------------------------------------- modals

function TransactionModal({ kind, onClose }) {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const base = useId()
  const isIncome = kind === 'income'
  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const [category, setCategory] = useState(isIncome ? 'income' : 'food')
  const [accountId, setAccountId] = useState(life.accounts[0]?.id ?? '')
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const value = num(amount)
    if (!(value > 0)) return setError('Enter an amount above zero.')
    if (!accountId) return setError('Add an account first.')
    lifeDispatch({
      type: 'TX_ADD',
      tx: { id: uid(), accountId, date, payee: payee.trim() || (isIncome ? 'Income' : 'Expense'), category: isIncome ? 'income' : category, amount: isIncome ? value : -value },
    })
    toast(isIncome ? 'Income added' : 'Expense added')
    onClose()
    return undefined
  }

  return (
    <Modal
      title={isIncome ? 'Add income' : 'Add expense'}
      size="sm"
      dirty={Boolean(amount || payee)}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            {isIncome ? 'Add income' : 'Add expense'}
          </button>
        </>
      )}
    >
      <div className="adm-field">
        <label htmlFor={`${base}-amt`}>Amount ({life.currency})</label>
        <input id={`${base}-amt`} data-autofocus inputMode="decimal" placeholder="0.00" value={amount} aria-invalid={error ? 'true' : undefined} onChange={(e) => (setAmount(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-payee`}>{isIncome ? 'From' : 'Payee'}</label>
        <input id={`${base}-payee`} value={payee} placeholder={isIncome ? 'Client, employer…' : 'Shop, service…'} onChange={(e) => setPayee(e.target.value)} />
      </div>
      {!isIncome && (
        <div className="adm-field">
          <label htmlFor={`${base}-cat`}>Category</label>
          <select id={`${base}-cat`} value={category} onChange={(e) => setCategory(e.target.value)}>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="adm-field">
        <label htmlFor={`${base}-acc`}>Account</label>
        <select id={`${base}-acc`} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {life.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-date`}>Date</label>
        <input id={`${base}-date`} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
    </Modal>
  )
}

function AccountModal({ onClose }) {
  const { life, lifeDispatch, toast } = useAdmin()
  const base = useId()
  const [name, setName] = useState('')
  const [note, setNote] = useState('')
  const [opening, setOpening] = useState('')
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const start = opening.trim() ? num(opening) : 0
    if (!name.trim()) return setError('Name the account.')
    if (Number.isNaN(start)) return setError('The starting balance must be a number.')
    lifeDispatch({ type: 'ACCOUNT_ADD', account: { id: uid(), name: name.trim(), note: note.trim(), opening: start } })
    toast('Account added')
    onClose()
    return undefined
  }

  return (
    <Modal
      title="New account"
      size="sm"
      dirty={Boolean(name || note || opening)}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            Add account
          </button>
        </>
      )}
    >
      <div className="adm-field">
        <label htmlFor={`${base}-n`}>Name</label>
        <input id={`${base}-n`} data-autofocus value={name} placeholder="Savings" aria-invalid={error ? 'true' : undefined} onChange={(e) => (setName(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-note`}>Note (optional)</label>
        <input id={`${base}-note`} value={note} placeholder="Bank, card or purpose" onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-open`}>Starting balance ({life.currency})</label>
        <input id={`${base}-open`} inputMode="decimal" value={opening} placeholder="0" onChange={(e) => setOpening(e.target.value)} />
      </div>
    </Modal>
  )
}

function GoalModal({ onClose }) {
  const { life, lifeDispatch, toast } = useAdmin()
  const base = useId()
  const [name, setName] = useState('')
  const [target, setTarget] = useState('')
  const [saved, setSaved] = useState('')
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const t = num(target)
    const s = saved.trim() ? num(saved) : 0
    if (!name.trim()) return setError('Name the goal.')
    if (!(t > 0)) return setError('The target must be above zero.')
    if (Number.isNaN(s) || s < 0) return setError('Saved so far must be zero or more.')
    lifeDispatch({ type: 'GOAL_ADD', goal: { id: uid(), name: name.trim(), target: t, saved: s } })
    toast('Goal added')
    onClose()
    return undefined
  }

  return (
    <Modal
      title="New goal"
      size="sm"
      dirty={Boolean(name || target || saved)}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            Add goal
          </button>
        </>
      )}
    >
      <div className="adm-field">
        <label htmlFor={`${base}-n`}>Goal</label>
        <input id={`${base}-n`} data-autofocus value={name} placeholder="Emergency fund" aria-invalid={error ? 'true' : undefined} onChange={(e) => (setName(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-t`}>Target ({life.currency})</label>
        <input id={`${base}-t`} inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-s`}>Saved so far ({life.currency})</label>
        <input id={`${base}-s`} inputMode="decimal" value={saved} placeholder="0" onChange={(e) => setSaved(e.target.value)} />
      </div>
    </Modal>
  )
}

export function MoneyEditor({ editing, onClose }) {
  if (editing.what === 'account') return <AccountModal onClose={onClose} />
  if (editing.what === 'goal') return <GoalModal onClose={onClose} />
  return <TransactionModal kind={editing.what} onClose={onClose} />
}

// ---------------------------------------------------------------- overview

// Money in (amber) above the line, money out (grey) below it, by month, with the net as a line.
function InOutChart({ months, life, today }) {
  const data = months.map((m) => ({ m, ...monthTotals(life, m) }))
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.spent]))
  const W = 520
  const H = 240
  const mid = H / 2 - 8
  const slot = W / data.length
  const bar = Math.min(34, slot * 0.4)
  const scale = (mid - 14) / max
  const cur = formatMoney
  const net = data.map((d, i) => [slot * i + slot / 2, mid - (d.income - d.spent) * scale])
  const path = net.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart" role="img" aria-label={`Money in and out by month: ${data.map((d) => `${monthName(d.m)} in ${cur(d.income, life.currency)}, out ${cur(d.spent, life.currency)}`).join('; ')}`}>
      <line x1="0" x2={W} y1={mid} y2={mid} className="cx-chart-axis" />
      {data.map((d, i) => (
        <g key={d.m} style={{ '--i': i }}>
          <rect x={slot * i + slot / 2 - bar / 2} width={bar} y={mid - d.income * scale} height={Math.max(d.income * scale, 0)} rx="5" className="cx-bar is-in" />
          <rect x={slot * i + slot / 2 - bar / 2} width={bar} y={mid} height={Math.max(d.spent * scale, 0)} rx="5" className="cx-bar is-out" />
          <text x={slot * i + slot / 2} y={H - 6} textAnchor="middle" className={`cx-chart-label${d.m === monthOf(today) ? ' is-now' : ''}`}>
            {monthName(d.m, 'short')}
          </text>
        </g>
      ))}
      {data.length > 1 && <path d={path} className="cx-chart-net" pathLength="1" />}
    </svg>
  )
}

function Transactions() {
  const { life, lifeDispatch, toast } = useAdmin()
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const list = useMemo(
    () =>
      [...life.transactions]
        .filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 : t.amount < 0))
        .filter((t) => !query.trim() || `${t.payee} ${categoryOf(t.category).label}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .slice(0, 60),
    [life.transactions, filter, query],
  )
  const accountName = (id) => life.accounts.find((a) => a.id === id)?.name ?? ''

  return (
    <section className="cx-card cx-tx">
      <div className="cx-tx-bar">
        <label className="cx-search">
          <TbSearch aria-hidden="true" />
          <input type="search" placeholder="Search payees" aria-label="Search payees" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Pills label="Type" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'All' }, { id: 'in', label: 'In' }, { id: 'out', label: 'Out' }]} />
      </div>
      {!list.length ? (
        <Empty icon={TbWallet} title={life.transactions.length ? 'Nothing matches' : 'No movements yet'}>
          {life.transactions.length ? 'Try a different filter.' : 'Add an expense or income to get started.'}
        </Empty>
      ) : (
        <ul className="cx-tx-list">
          {list.map((t, i) => {
            const c = categoryOf(t.category)
            return (
              <li key={t.id} style={{ '--i': Math.min(i, 12), '--t': c.color }}>
                <span className="cx-tx-ico" aria-hidden="true">
                  {t.amount > 0 ? <TbArrowDownLeft /> : <TbArrowUpRight />}
                </span>
                <span className="cx-tx-main">
                  <strong>{t.payee}</strong>
                  <small>
                    {shortDate(t.date)} · {c.label} · {accountName(t.accountId)}
                  </small>
                </span>
                <b className={t.amount > 0 ? 'is-in' : ''}>{formatMoney(t.amount, life.currency, { sign: true })}</b>
                <button
                  type="button"
                  className="adm-icon-btn"
                  aria-label={`Delete ${t.payee}`}
                  onClick={() => {
                    lifeDispatch({ type: 'TX_DELETE', id: t.id })
                    toast('Movement deleted', { label: 'Undo', run: () => lifeDispatch({ type: 'TX_RESTORE', tx: t }) })
                  }}
                >
                  <TbTrash aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Overview() {
  const { life, today, newAccount } = useAdmin()
  const months = lastMonths(today, 4)
  const total = totalBalance(life)
  const cur = life.currency
  const lastThirty = (id) => life.transactions.filter((t) => t.accountId === id && t.date >= new Date(Date.parse(today) - 30 * 86400000).toISOString().slice(0, 10)).length

  return (
    <>
      <div className="cx-accounts">
        {life.accounts.map((a, i) => (
          <div className="cx-card cx-account" key={a.id} style={{ '--i': i }}>
            <span className="cx-account-name">
              <TbWallet aria-hidden="true" />
              <strong>{a.name}</strong>
              {a.note && <small>{a.note}</small>}
            </span>
            <b>{formatMoney(accountBalance(life, a), cur)}</b>
            <small>{lastThirty(a.id)} movements in 30 days</small>
          </div>
        ))}
        <button type="button" className="cx-card cx-account is-add" onClick={newAccount} style={{ '--i': life.accounts.length }}>
          <TbPlus aria-hidden="true" /> Add account
        </button>
        <div className="cx-card cx-account is-total" style={{ '--i': life.accounts.length + 1 }}>
          <span className="cx-account-name">
            <small>Everything</small>
          </span>
          <b>
            <CountUp value={total} format={(n) => formatMoney(Math.round(n * 100) / 100, cur)} />
          </b>
          <small>
            {life.goals.length} {life.goals.length === 1 ? 'goal' : 'goals'} in progress
          </small>
        </div>
      </div>

      <div className="cx-split is-money">
        <section className="cx-card">
          <h2>In and out</h2>
          <p className="cx-card-sub">By month · income above, spending below · the line is what is left</p>
          <InOutChart months={months} life={life} today={today} />
        </section>
        <Transactions />
      </div>
    </>
  )
}

// ---------------------------------------------------------------- budget

function BudgetRow({ category, spent, limit, index }) {
  const { life, lifeDispatch } = useAdmin()
  const [draft, setDraft] = useState(limit ? String(limit) : '')
  const pct = limit ? Math.min(100, (spent / limit) * 100) : 0
  const over = limit && spent > limit
  const commit = () => {
    const v = draft.trim() ? num(draft) : 0
    if (Number.isNaN(v) || v < 0) return setDraft(limit ? String(limit) : '')
    lifeDispatch({ type: 'BUDGET_SET', category: category.id, limit: v })
    return undefined
  }

  return (
    <li className="cx-budget-row" style={{ '--i': index, '--t': category.color }}>
      <span className="cx-budget-name">
        <i aria-hidden="true" />
        <strong>{category.label}</strong>
      </span>
      <span className="cx-budget-bar" role="img" aria-label={limit ? `${Math.round(pct)}% of the budget used` : 'No budget set'}>
        <i className={over ? 'is-over' : ''} style={{ width: `${pct}%` }} />
      </span>
      <span className={`cx-budget-fig${over ? ' is-over' : ''}`}>
        {formatMoney(spent, life.currency)}
        {limit ? <small> / {formatMoney(limit, life.currency)}</small> : null}
      </span>
      <label className="cx-budget-input">
        <span className="adm-visually-hidden">Monthly budget for {category.label}</span>
        <input inputMode="decimal" placeholder="Set limit" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
      </label>
    </li>
  )
}

function Budget() {
  const { life, today } = useAdmin()
  const month = monthOf(today)
  const spent = spendByCategory(life, month)
  const { income, spent: totalSpent } = monthTotals(life, month)
  const budgeted = Object.values(life.budgets).reduce((s, v) => s + v, 0)
  // Only categories with a limit count against the budget.
  const budgetedSpend = Object.keys(life.budgets).reduce((sum, id) => sum + (spent[id] ?? 0), 0)
  const left = budgeted - budgetedSpend

  return (
    <div className="cx-split is-money">
      <section className="cx-card">
        <h2>{monthName(month)} budget</h2>
        <p className="cx-card-sub">Set a monthly limit for each category. Bars fill as you spend.</p>
        <ul className="cx-budget">
          {EXPENSE_CATEGORIES.map((c, i) => (
            <BudgetRow key={c.id} category={c} spent={spent[c.id] ?? 0} limit={life.budgets[c.id] ?? 0} index={i} />
          ))}
        </ul>
      </section>
      <section className="cx-card cx-summary">
        <h2>This month</h2>
        <dl>
          <div>
            <dt>Income</dt>
            <dd className="is-in">{formatMoney(income, life.currency)}</dd>
          </div>
          <div>
            <dt>Spent</dt>
            <dd>{formatMoney(totalSpent, life.currency)}</dd>
          </div>
          <div>
            <dt>Budgeted</dt>
            <dd>{budgeted ? formatMoney(budgeted, life.currency) : '–'}</dd>
          </div>
          <div>
            <dt>{left >= 0 ? 'Left to spend' : 'Over budget'}</dt>
            <dd className={left < 0 && budgeted ? 'is-over' : ''}>{budgeted ? formatMoney(Math.abs(left), life.currency) : '–'}</dd>
          </div>
        </dl>
      </section>
    </div>
  )
}

// ---------------------------------------------------------------- goals

function GoalCard({ goal, index }) {
  const { life, lifeDispatch, toast } = useAdmin()
  const [add, setAdd] = useState('')
  const pct = Math.min(100, Math.round((goal.saved / goal.target) * 100))
  const done = goal.saved >= goal.target
  const R = 44
  const C = 2 * Math.PI * R

  const fund = (sign) => {
    const v = num(add)
    if (!(v > 0)) return
    lifeDispatch({ type: 'GOAL_FUND', id: goal.id, amount: sign * v })
    setAdd('')
  }

  return (
    <article className={`cx-card cx-goal${done ? ' is-done' : ''}`} style={{ '--i': index }}>
      <svg viewBox="0 0 100 100" className="cx-goal-ring" role="img" aria-label={`${pct}% saved`}>
        <circle cx="50" cy="50" r={R} className="cx-ring-track" />
        <circle cx="50" cy="50" r={R} className="cx-ring-val" strokeDasharray={C} strokeDashoffset={C * (1 - pct / 100)} transform="rotate(-90 50 50)" />
        <text x="50" y="55" textAnchor="middle">
          {pct}%
        </text>
      </svg>
      <div className="cx-goal-body">
        <h3>{goal.name}</h3>
        <p>
          {formatMoney(goal.saved, life.currency)} <small>of {formatMoney(goal.target, life.currency)}</small>
        </p>
        <div className="cx-goal-fund">
          <input aria-label={`Amount for ${goal.name}`} inputMode="decimal" placeholder="Amount" value={add} onChange={(e) => setAdd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && fund(1)} />
          <button type="button" className="adm-btn is-ghost" onClick={() => fund(1)}>
            Add
          </button>
          <button type="button" className="adm-btn is-ghost" onClick={() => fund(-1)}>
            Take
          </button>
          <button
            type="button"
            className="adm-icon-btn"
            aria-label={`Delete ${goal.name}`}
            onClick={() => {
              if (!window.confirm(`Delete the goal “${goal.name}”?`)) return
              lifeDispatch({ type: 'GOAL_DELETE', id: goal.id })
              toast('Goal deleted')
            }}
          >
            <TbTrash aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  )
}

function Goals() {
  const { life, newGoal } = useAdmin()
  if (!life.goals.length)
    return (
      <Empty icon={TbTarget} title="No goals yet">
        <button type="button" className="adm-btn is-primary" onClick={newGoal}>
          <TbPlus aria-hidden="true" /> New goal
        </button>
      </Empty>
    )
  return (
    <div className="cx-goals">
      {life.goals.map((g, i) => (
        <GoalCard key={g.id} goal={g} index={i} />
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- page

export default function MoneyPage({ section }) {
  const { life, lifeDispatch, today, newExpense, newIncome, newGoal } = useAdmin()
  const { spent } = monthTotals(life, monthOf(today))
  const today_ = parseDate(today)
  const monthLabel = today_ ? today_.toLocaleDateString('en-GB', { month: 'long' }) : ''

  return (
    <div className="cx-page">
      <PageHead
        title="Money"
        sub={
          <>
            All accounts <strong>{formatMoney(totalBalance(life), life.currency)}</strong> · spent in {monthLabel} {formatMoney(spent, life.currency)}
          </>
        }
      >
        <label className="cx-currency">
          <span className="adm-visually-hidden">Currency</span>
          <select value={life.currency} onChange={(e) => lifeDispatch({ type: 'CURRENCY', currency: e.target.value })}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {section === 'goals' ? (
          <button type="button" className="adm-btn is-primary" onClick={newGoal}>
            <TbPlus aria-hidden="true" /> New goal
          </button>
        ) : (
          <>
            <button type="button" className="adm-btn is-ghost" onClick={newIncome}>
              <TbArrowDownLeft aria-hidden="true" /> Add income
            </button>
            <button type="button" className="adm-btn is-primary" onClick={newExpense}>
              <TbPlus aria-hidden="true" /> Add expense
            </button>
          </>
        )}
      </PageHead>
      {section === 'overview' && <Overview />}
      {section === 'budget' && <Budget />}
      {section === 'goals' && <Goals />}
    </div>
  )
}
