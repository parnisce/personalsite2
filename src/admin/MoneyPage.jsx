import { useId, useMemo, useState } from 'react'
import { TbArrowDownLeft, TbArrowUpRight, TbChevronLeft, TbChevronRight, TbDownload, TbPlayerPause, TbPlayerPlay, TbPlus, TbRepeat, TbSearch, TbTarget, TbTrash, TbTransfer, TbWallet } from 'react-icons/tb'
import { CountUp, Empty, PageHead, Pills } from './cairn-ui'
import { useAdmin } from './ctx'
import Modal from './Modal'
import {
  ACCOUNT_KINDS,
  EXPENSE_CATEGORIES,
  FREQUENCIES,
  INCOME_CATEGORIES,
  accountBalance,
  categoryOf,
  formatMoney,
  frequencyLabel,
  isTransfer,
  lastMonths,
  monthName,
  monthOf,
  monthTotals,
  monthlyEquivalent,
  spendByCategory,
  toCsv,
  totalBalance,
  upcoming,
} from './life'
import { addDays, longDate, parseDate, shortDate, toDateStr, uid } from './store'

const CURRENCIES = ['₱', '$', '€', '£', '¥', '₹', 'A$', 'C$']
const num = (text) => {
  const n = Number(String(text).replace(/,/g, ''))
  return Number.isFinite(n) ? n : NaN
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const kindLabel = (id) => ACCOUNT_KINDS.find((k) => k.id === id)?.label.split(' (')[0] ?? 'Account'

// ---------------------------------------------------------------- modals

// Adds income or an expense, once or on a schedule; or edits a movement that already exists.
function TransactionModal({ kind: kindProp, tx, onClose }) {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const base = useId()
  const editing = Boolean(tx)
  const kind = editing ? (tx.amount > 0 ? 'income' : 'expense') : kindProp
  const isIncome = kind === 'income'
  const categories = isIncome ? INCOME_CATEGORIES : EXPENSE_CATEGORIES

  const [amount, setAmount] = useState(editing ? String(Math.abs(tx.amount)) : '')
  const [payee, setPayee] = useState(editing ? tx.payee : '')
  const [category, setCategory] = useState(editing ? tx.category : isIncome ? 'salary' : 'food')
  const [accountId, setAccountId] = useState(editing ? tx.accountId : life.accounts[0]?.id ?? '')
  const [date, setDate] = useState(editing ? tx.date : today)
  const [frequency, setFrequency] = useState('once')
  const [error, setError] = useState('')
  const recurring = !editing && frequency !== 'once'

  const submit = (e) => {
    e.preventDefault()
    const value = num(amount)
    if (!(value > 0)) return setError('Enter an amount above zero.')
    if (!accountId) return setError('Add an account first.')
    const name = payee.trim() || (isIncome ? 'Income' : 'Expense')
    if (editing) {
      lifeDispatch({ type: 'TX_UPDATE', tx: { ...tx, accountId, date, payee: name, category, amount: isIncome ? value : -value } })
      toast('Changes saved')
    } else if (recurring) {
      const anchor = Number(date.slice(8))
      lifeDispatch({ type: 'RECUR_ADD', today, item: { id: uid(), kind, accountId, payee: name, category, amount: value, frequency, start: date, next: date, anchor, active: true } })
      toast(`${isIncome ? 'Income' : 'Bill'} scheduled ${frequencyLabel(frequency).toLowerCase()}`)
    } else {
      lifeDispatch({ type: 'TX_ADD', tx: { id: uid(), accountId, date, payee: name, category, amount: isIncome ? value : -value } })
      toast(isIncome ? 'Income added' : 'Expense added')
    }
    onClose()
    return undefined
  }

  const remove = () => {
    lifeDispatch({ type: 'TX_DELETE', id: tx.id })
    onClose()
    toast('Movement deleted', { label: 'Undo', run: () => lifeDispatch({ type: 'TX_RESTORE', tx }) })
  }

  return (
    <Modal
      title={editing ? 'Edit movement' : isIncome ? 'Add income' : 'Add expense'}
      size="sm"
      dirty={Boolean(amount || payee) && !editing}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          {editing && (
            <button type="button" className="adm-btn is-danger" onClick={remove}>
              <TbTrash aria-hidden="true" /> Delete
            </button>
          )}
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            {editing ? 'Save' : recurring ? 'Schedule' : isIncome ? 'Add income' : 'Add expense'}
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
        <input id={`${base}-payee`} value={payee} placeholder={isIncome ? 'Employer, client…' : 'Shop, landlord, service…'} onChange={(e) => setPayee(e.target.value)} />
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-cat`}>Category</label>
        <select id={`${base}-cat`} value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
      {(!isIncome || editing) && (
        <div className="adm-field">
          <label htmlFor={`${base}-acc`}>{isIncome ? 'Paid into' : 'Paid from'}</label>
          <select id={`${base}-acc`} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {life.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {!editing && (
        <div className="adm-field">
          <label htmlFor={`${base}-freq`}>How often</label>
          <select id={`${base}-freq`} value={frequency} onChange={(e) => setFrequency(e.target.value)}>
            {FREQUENCIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          {recurring && <small className="cx-count">Posts automatically {frequencyLabel(frequency).toLowerCase()} from the date below, and never twice.</small>}
        </div>
      )}
      <div className="adm-field">
        <label htmlFor={`${base}-date`}>{recurring ? 'First date' : 'Date'}</label>
        <input id={`${base}-date`} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
    </Modal>
  )
}

function TransferModal({ onClose }) {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const base = useId()
  const [from, setFrom] = useState(life.accounts[0]?.id ?? '')
  const [to, setTo] = useState(life.accounts[1]?.id ?? '')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today)
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const v = num(amount)
    if (from === to) return setError('Pick two different accounts.')
    if (!(v > 0)) return setError('Enter an amount above zero.')
    lifeDispatch({ type: 'TRANSFER_ADD', from, to, amount: v, date, note: '' })
    toast('Transfer recorded')
    onClose()
    return undefined
  }

  return (
    <Modal
      title="Transfer between accounts"
      size="sm"
      dirty={Boolean(amount)}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            Transfer
          </button>
        </>
      )}
    >
      <div className="adm-field">
        <label htmlFor={`${base}-from`}>From</label>
        <select id={`${base}-from`} value={from} onChange={(e) => setFrom(e.target.value)}>
          {life.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-to`}>To</label>
        <select id={`${base}-to`} value={to} onChange={(e) => setTo(e.target.value)}>
          {life.accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-amt`}>Amount ({life.currency})</label>
        <input id={`${base}-amt`} data-autofocus inputMode="decimal" value={amount} aria-invalid={error ? 'true' : undefined} onChange={(e) => (setAmount(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-date`}>Date</label>
        <input id={`${base}-date`} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
    </Modal>
  )
}

function AccountModal({ account, onClose }) {
  const { life, lifeDispatch, toast } = useAdmin()
  const base = useId()
  const editing = Boolean(account)
  const [name, setName] = useState(account?.name ?? '')
  const [note, setNote] = useState(account?.note ?? '')
  const [kind, setKind] = useState(account?.kind ?? 'bank')
  const [opening, setOpening] = useState(account ? String(account.opening || '') : '')
  const [error, setError] = useState('')

  const submit = (e) => {
    e.preventDefault()
    const start = opening.trim() ? num(opening) : 0
    if (!name.trim()) return setError('Name the account.')
    if (Number.isNaN(start)) return setError('The starting balance must be a number.')
    const next = { id: account?.id ?? uid(), name: name.trim(), note: note.trim(), kind, opening: start }
    lifeDispatch(editing ? { type: 'ACCOUNT_UPDATE', account: next } : { type: 'ACCOUNT_ADD', account: next })
    toast(editing ? 'Changes saved' : 'Account added')
    onClose()
    return undefined
  }

  const remove = () => {
    const count = life.transactions.filter((t) => t.accountId === account.id).length
    if (life.accounts.length === 1) return window.alert('Keep at least one account.')
    if (!window.confirm(`Delete “${account.name}”${count ? ` and its ${count} movement${count === 1 ? '' : 's'}` : ''}?`)) return undefined
    lifeDispatch({ type: 'ACCOUNT_DELETE', id: account.id })
    toast('Account deleted')
    onClose()
    return undefined
  }

  return (
    <Modal
      title={editing ? 'Edit account' : 'New account'}
      size="sm"
      dirty={!editing && Boolean(name || note || opening)}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          {editing && (
            <button type="button" className="adm-btn is-danger" onClick={remove}>
              <TbTrash aria-hidden="true" /> Delete
            </button>
          )}
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            {editing ? 'Save' : 'Add account'}
          </button>
        </>
      )}
    >
      <div className="adm-field">
        <label htmlFor={`${base}-n`}>Name</label>
        <input id={`${base}-n`} data-autofocus value={name} placeholder="BDO Savings, GCash…" aria-invalid={error ? 'true' : undefined} onChange={(e) => (setName(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-kind`}>Type</label>
        <select id={`${base}-kind`} value={kind} onChange={(e) => setKind(e.target.value)}>
          {ACCOUNT_KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-note`}>Note (optional)</label>
        <input id={`${base}-note`} value={note} placeholder="Last 4 digits, purpose…" onChange={(e) => setNote(e.target.value)} />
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
  const { life } = useAdmin()
  if (editing.what === 'account') return <AccountModal key={editing.id ?? 'new'} account={life.accounts.find((a) => a.id === editing.id)} onClose={onClose} />
  if (editing.what === 'goal') return <GoalModal onClose={onClose} />
  if (editing.what === 'transfer') return <TransferModal onClose={onClose} />
  if (editing.what === 'tx') {
    const tx = life.transactions.find((t) => t.id === editing.id)
    return tx ? <TransactionModal key={tx.id} tx={tx} onClose={onClose} /> : null
  }
  return <TransactionModal kind={editing.what} onClose={onClose} />
}

// ---------------------------------------------------------------- shared rows

function TxList({ list, empty }) {
  const { life, editTx } = useAdmin()
  const accountName = (id) => life.accounts.find((a) => a.id === id)?.name ?? ''
  if (!list.length) return empty
  return (
    <ul className="cx-tx-list">
      {list.map((t, i) => {
        const c = categoryOf(t.category)
        return (
          <li key={t.id} style={{ '--i': Math.min(i, 12), '--t': c.color }}>
            <button type="button" className="cx-tx-open" onClick={() => editTx(t.id)} aria-label={`Edit ${t.payee}`}>
              <span className="cx-tx-ico" aria-hidden="true">
                {isTransfer(t) ? <TbTransfer /> : t.amount > 0 ? <TbArrowDownLeft /> : <TbArrowUpRight />}
              </span>
              <span className="cx-tx-main">
                <strong>
                  {t.payee}
                  {t.recurringId && <TbRepeat className="cx-tx-rep" aria-label="Repeats" />}
                </strong>
                <small>
                  {shortDate(t.date)} · {c.label} · {accountName(t.accountId)}
                </small>
              </span>
              <b className={t.amount > 0 && !isTransfer(t) ? 'is-in' : ''}>{formatMoney(t.amount, life.currency, { sign: true })}</b>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function Transactions() {
  const { life } = useAdmin()
  const [filter, setFilter] = useState('all')
  const [account, setAccount] = useState('all')
  const [query, setQuery] = useState('')
  const list = useMemo(
    () =>
      [...life.transactions]
        .filter((t) => filter === 'all' || (filter === 'in' ? t.amount > 0 && !isTransfer(t) : t.amount < 0 && !isTransfer(t)))
        .filter((t) => account === 'all' || t.accountId === account)
        .filter((t) => !query.trim() || `${t.payee} ${categoryOf(t.category).label}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
        .slice(0, 80),
    [life.transactions, filter, account, query],
  )

  return (
    <section className="cx-card cx-tx">
      <div className="cx-tx-bar">
        <label className="cx-search">
          <TbSearch aria-hidden="true" />
          <input type="search" placeholder="Search payees" aria-label="Search payees" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Pills label="Type" value={filter} onChange={setFilter} options={[{ id: 'all', label: 'All' }, { id: 'in', label: 'In' }, { id: 'out', label: 'Out' }]} />
        {life.accounts.length > 1 && (
          <select className="cx-select" aria-label="Account" value={account} onChange={(e) => setAccount(e.target.value)}>
            <option value="all">All accounts</option>
            {life.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
      </div>
      <TxList
        list={list}
        empty={
          <Empty icon={TbWallet} title={life.transactions.length ? 'Nothing matches' : 'No movements yet'}>
            {life.transactions.length ? 'Try a different filter.' : 'Add an expense or income to get started.'}
          </Empty>
        }
      />
    </section>
  )
}

// ---------------------------------------------------------------- overview

// Money in (above the line) and out (below it), by month, with what is left as a line.
function InOutChart({ months, life, today }) {
  const data = months.map((m) => ({ m, ...monthTotals(life, m) }))
  const max = Math.max(1, ...data.flatMap((d) => [d.income, d.spent]))
  const W = 520
  const H = 240
  const mid = H / 2 - 8
  const slot = W / data.length
  const bar = Math.min(34, slot * 0.4)
  const scale = (mid - 14) / max
  const net = data.map((d, i) => [slot * i + slot / 2, mid - (d.income - d.spent) * scale])
  const path = net.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cx-chart" role="img" aria-label={`Money in and out by month: ${data.map((d) => `${monthName(d.m)} in ${formatMoney(d.income, life.currency)}, out ${formatMoney(d.spent, life.currency)}`).join('; ')}`}>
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

function Upcoming() {
  const { life, today } = useAdmin()
  const list = upcoming(life, today, 30).slice(0, 6)
  return (
    <section className="cx-card">
      <h2>Coming up</h2>
      <p className="cx-card-sub">Scheduled income and bills in the next 30 days</p>
      {list.length ? (
        <ul className="cx-up">
          {list.map((r, i) => (
            <li key={`${r.id}-${r.date}`} style={{ '--i': i }}>
              <span className={`cx-up-date${r.kind === 'income' ? ' is-in' : ''}`}>
                <b>{Number(r.date.slice(8))}</b>
                <small>{parseDate(r.date).toLocaleDateString('en-GB', { month: 'short' })}</small>
              </span>
              <span className="cx-tx-main">
                <strong>{r.payee}</strong>
                <small>{frequencyLabel(r.frequency)}</small>
              </span>
              <b className={r.kind === 'income' ? 'is-in' : ''}>{formatMoney(r.kind === 'income' ? r.amount : -r.amount, life.currency, { sign: true })}</b>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cx-card-sub cx-up-empty">Nothing scheduled. Add income or an expense and pick Everyday, Weekly, Bi-weekly or Monthly.</p>
      )}
    </section>
  )
}

function Overview() {
  const { life, today, newAccount, editAccount } = useAdmin()
  const months = lastMonths(today, 4)
  const total = totalBalance(life)
  const cur = life.currency
  const since = addDays(today, -30)
  const recent = (id) => life.transactions.filter((t) => t.accountId === id && t.date >= since).length

  return (
    <>
      <div className="cx-accounts">
        {life.accounts.map((a, i) => (
          <button type="button" className="cx-card cx-account" key={a.id} style={{ '--i': i }} onClick={() => editAccount(a.id)} aria-label={`Edit ${a.name}`}>
            <span className="cx-account-name">
              <TbWallet aria-hidden="true" />
              <strong>{a.name}</strong>
              <small>{a.note || kindLabel(a.kind)}</small>
            </span>
            <b>{formatMoney(accountBalance(life, a), cur)}</b>
            <small>
              {kindLabel(a.kind)} · {recent(a.id)} movements in 30 days
            </small>
          </button>
        ))}
        <button type="button" className="cx-card cx-account is-add" onClick={newAccount} style={{ '--i': life.accounts.length }}>
          <TbPlus aria-hidden="true" /> Add account
        </button>
        <div className="cx-card cx-account is-total" style={{ '--i': life.accounts.length + 1 }}>
          <span className="cx-account-name">
            <small>All accounts</small>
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
        <div className="cx-stack">
          <section className="cx-card">
            <h2>In and out</h2>
            <p className="cx-card-sub">By month · income above, spending below · the line is what is left</p>
            <InOutChart months={months} life={life} today={today} />
          </section>
          <Upcoming />
        </div>
        <Transactions />
      </div>
    </>
  )
}

// ---------------------------------------------------------------- monthly

function Monthly() {
  const { life, today } = useAdmin()
  const cur = life.currency
  const [month, setMonth] = useState(monthOf(today))
  const prev = lastMonths(`${month}-15`, 2)[0]
  const isNow = month === monthOf(today)

  const shift = (n) => {
    const d = parseDate(`${month}-15`)
    d.setMonth(d.getMonth() + n)
    setMonth(monthOf(toDateStr(d)))
  }

  const { list, totals, last, byCat, daily, dim, commitments } = useMemo(() => {
    const list = life.transactions.filter((t) => monthOf(t.date) === month && !isTransfer(t)).sort((a, b) => (a.date < b.date ? 1 : -1))
    const [y, m] = month.split('-').map(Number)
    const dim = new Date(y, m, 0).getDate()
    const daily = Array.from({ length: dim }, () => 0)
    for (const t of list) if (t.amount < 0) daily[Number(t.date.slice(8)) - 1] += -t.amount
    const commitments = life.recurring.filter((r) => r.active && r.kind === 'expense').reduce((s, r) => s + monthlyEquivalent(r.amount, r.frequency), 0)
    return { list, totals: monthTotals(life, month), last: monthTotals(life, prev), byCat: spendByCategory(life, month), daily, dim, commitments }
  }, [life, month, prev])

  const net = totals.income - totals.spent
  const delta = last.spent ? Math.round(((totals.spent - last.spent) / last.spent) * 100) : null
  const rate = totals.income ? Math.round((net / totals.income) * 100) : null
  const maxDay = Math.max(1, ...daily)
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])
  const expenses = list.filter((t) => t.amount < 0)
  const [show, setShow] = useState('out')
  const shown = show === 'all' ? list : show === 'in' ? list.filter((t) => t.amount > 0) : expenses

  const exportCsv = () => {
    const url = URL.createObjectURL(new Blob([toCsv(life, list)], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `money-${month}.csv`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  return (
    <>
      <div className="cx-monthbar">
        <button type="button" className="adm-icon-btn" aria-label="Previous month" onClick={() => shift(-1)}>
          <TbChevronLeft aria-hidden="true" />
        </button>
        <h2>
          {monthName(month)} {month.slice(0, 4)}
        </h2>
        <button type="button" className="adm-icon-btn" aria-label="Next month" disabled={isNow} onClick={() => shift(1)}>
          <TbChevronRight aria-hidden="true" />
        </button>
        {!isNow && (
          <button type="button" className="adm-btn is-ghost" onClick={() => setMonth(monthOf(today))}>
            This month
          </button>
        )}
        <span className="adm-spacer" />
        <button type="button" className="adm-btn is-ghost" onClick={exportCsv} disabled={!list.length}>
          <TbDownload aria-hidden="true" /> Export CSV
        </button>
      </div>

      <div className="cx-kpis">
        <div className="cx-card cx-kpi" style={{ '--i': 0 }}>
          <small>Spent</small>
          <b>
            <CountUp value={totals.spent} format={(n) => formatMoney(Math.round(n), cur)} />
          </b>
          <span className={delta === null ? '' : delta > 0 ? 'is-down' : 'is-up'}>{delta === null ? 'No data last month' : `${delta > 0 ? '+' : ''}${delta}% vs ${monthName(prev, 'short')}`}</span>
        </div>
        <div className="cx-card cx-kpi" style={{ '--i': 1 }}>
          <small>Income</small>
          <b className="is-in">
            <CountUp value={totals.income} format={(n) => formatMoney(Math.round(n), cur)} />
          </b>
          <span>{formatMoney(last.income, cur)} in {monthName(prev, 'short')}</span>
        </div>
        <div className="cx-card cx-kpi" style={{ '--i': 2 }}>
          <small>{net >= 0 ? 'Saved' : 'Overspent'}</small>
          <b className={net < 0 ? 'is-over' : ''}>
            <CountUp value={Math.abs(net)} format={(n) => formatMoney(Math.round(n), cur)} />
          </b>
          <span>{rate === null ? 'No income yet' : `${rate}% of income`}</span>
        </div>
        <div className="cx-card cx-kpi" style={{ '--i': 3 }}>
          <small>Fixed bills a month</small>
          <b>{formatMoney(Math.round(commitments), cur)}</b>
          <span>{plural(life.recurring.filter((r) => r.active && r.kind === 'expense').length, 'recurring bill')}</span>
        </div>
      </div>

      <div className="cx-split is-money">
        <div className="cx-stack">
          <section className="cx-card">
            <h2>Spending by day</h2>
            <p className="cx-card-sub">{totals.spent ? `Average ${formatMoney(Math.round(totals.spent / (isNow ? Number(today.slice(8)) : dim)), cur)} a day` : 'No spending this month'}</p>
            <div className="cx-daybars" role="img" aria-label="Spending for each day of the month">
              {daily.map((v, i) => (
                <i key={i} className={isNow && i + 1 === Number(today.slice(8)) ? 'is-today' : ''} style={{ '--h': `${Math.max(3, (v / maxDay) * 100)}%`, '--k': i }} title={`${i + 1}: ${formatMoney(v, cur)}`} />
              ))}
            </div>
          </section>
          <section className="cx-card">
            <h2>By category</h2>
            <p className="cx-card-sub">{cats.length ? `${categoryOf(cats[0][0]).label} is the biggest share` : 'Nothing spent yet'}</p>
            {cats.length > 0 && (
              <ul className="cx-budget">
                {cats.map(([id, v], i) => {
                  const c = categoryOf(id)
                  const limit = life.budgets[id]
                  const pct = limit ? Math.min(100, (v / limit) * 100) : (v / totals.spent) * 100
                  return (
                    <li key={id} className="cx-budget-row is-compact" style={{ '--i': i, '--t': c.color }}>
                      <span className="cx-budget-name">
                        <i aria-hidden="true" />
                        <strong>{c.label}</strong>
                      </span>
                      <span className="cx-budget-bar" role="presentation">
                        <i className={limit && v > limit ? 'is-over' : ''} style={{ width: `${pct}%` }} />
                      </span>
                      <span className={`cx-budget-fig${limit && v > limit ? ' is-over' : ''}`}>
                        {formatMoney(v, cur)}
                        {limit ? <small> / {formatMoney(limit, cur)}</small> : <small> · {Math.round((v / totals.spent) * 100)}%</small>}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>

        <section className="cx-card cx-tx">
          <div className="cx-tx-bar">
            <h2 className="cx-grow">{monthName(month)} movements</h2>
            <Pills label="Show" value={show} onChange={setShow} options={[{ id: 'out', label: 'Expenses' }, { id: 'in', label: 'Income' }, { id: 'all', label: 'All' }]} />
          </div>
          <TxList list={shown} empty={<Empty icon={TbWallet} title="Nothing here">No movements for this month.</Empty>} />
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- repeating income and bills

function Recurring() {
  const { life, lifeDispatch, toast, newIncome, newExpense } = useAdmin()
  const cur = life.currency
  const accountName = (id) => life.accounts.find((a) => a.id === id)?.name ?? ''
  const income = life.recurring.filter((r) => r.kind === 'income')
  const bills = life.recurring.filter((r) => r.kind === 'expense')
  const sum = (list) => list.filter((r) => r.active).reduce((s, r) => s + monthlyEquivalent(r.amount, r.frequency), 0)
  const monthlyIn = sum(income)
  const monthlyOut = sum(bills)

  const group = ({ title, sub, list, kind, add }) => (
    <section key={title} className="cx-card">
      <header className="cx-w-head">
        <div>
          <h2>{title}</h2>
          <p className="cx-card-sub">{sub}</p>
        </div>
        <button type="button" className="adm-btn is-ghost" onClick={add}>
          <TbPlus aria-hidden="true" /> Add
        </button>
      </header>
      {list.length ? (
        <ul className="cx-rec">
          {list.map((r, i) => (
            <li key={r.id} className={r.active ? '' : 'is-paused'} style={{ '--i': i }}>
              <span className="cx-tx-main">
                <strong>{r.payee}</strong>
                <small>
                  {frequencyLabel(r.frequency)} · {categoryOf(r.category).label} · {accountName(r.accountId)} · {r.active ? `next ${longDate(r.next).split(' ').slice(0, 3).join(' ')}` : 'paused'}
                </small>
              </span>
              <b className={kind === 'income' ? 'is-in' : ''}>{formatMoney(r.amount, cur)}</b>
              <button type="button" className="adm-icon-btn" aria-label={r.active ? `Pause ${r.payee}` : `Resume ${r.payee}`} onClick={() => lifeDispatch({ type: 'RECUR_TOGGLE', id: r.id })}>
                {r.active ? <TbPlayerPause aria-hidden="true" /> : <TbPlayerPlay aria-hidden="true" />}
              </button>
              <button
                type="button"
                className="adm-icon-btn"
                aria-label={`Delete ${r.payee}`}
                onClick={() => {
                  if (!window.confirm(`Stop “${r.payee}”? Movements already posted stay in your history.`)) return
                  lifeDispatch({ type: 'RECUR_DELETE', id: r.id })
                  toast('Schedule removed')
                }}
              >
                <TbTrash aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="cx-card-sub cx-up-empty">None yet.</p>
      )}
    </section>
  )

  return (
    <>
      <div className="cx-kpis is-three">
        <div className="cx-card cx-kpi" style={{ '--i': 0 }}>
          <small>Income a month</small>
          <b className="is-in">{formatMoney(Math.round(monthlyIn), cur)}</b>
          <span>{plural(income.filter((r) => r.active).length, 'schedule')}</span>
        </div>
        <div className="cx-card cx-kpi" style={{ '--i': 1 }}>
          <small>Bills a month</small>
          <b>{formatMoney(Math.round(monthlyOut), cur)}</b>
          <span>{plural(bills.filter((r) => r.active).length, 'schedule')}</span>
        </div>
        <div className="cx-card cx-kpi" style={{ '--i': 2 }}>
          <small>Left after bills</small>
          <b className={monthlyIn - monthlyOut < 0 ? 'is-over' : ''}>{formatMoney(Math.round(monthlyIn - monthlyOut), cur)}</b>
          <span>weekly and bi-weekly shown as a monthly average</span>
        </div>
      </div>
      <div className="cx-split is-money">
        {group({ title: 'Repeating income', sub: 'Salary and other pay on a schedule', list: income, kind: 'income', add: newIncome })}
        {group({ title: 'Repeating bills', sub: 'Rent, subscriptions and other monthly expenses', list: bills, kind: 'expense', add: newExpense })}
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
  const { life, lifeDispatch, today, newExpense, newIncome, newGoal, newTransfer } = useAdmin()
  const { spent } = monthTotals(life, monthOf(today))
  const monthLabel = parseDate(today)?.toLocaleDateString('en-GB', { month: 'long' }) ?? ''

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
            {life.accounts.length > 1 && (
              <button type="button" className="adm-btn is-ghost" onClick={newTransfer}>
                <TbTransfer aria-hidden="true" /> Transfer
              </button>
            )}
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
      {section === 'monthly' && <Monthly />}
      {section === 'recurring' && <Recurring />}
      {section === 'budget' && <Budget />}
      {section === 'goals' && <Goals />}
    </div>
  )
}
