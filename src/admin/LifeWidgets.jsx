import { useState } from 'react'
import { TbArrowRight, TbCheck, TbFlame } from 'react-icons/tb'
import { CountUp } from './cairn-ui'
import { useAdmin } from './ctx'
import { MOODS, activeHabits, dayStreak, doneCount, formatMoney, fullDayAt, isDone, journalStreak, monthOf, monthTotals, totalBalance } from './life'
import { uid } from './store'

// Three compact cards for the Today page: one each for Habits, Journal and Money.

function Head({ title, href, link }) {
  return (
    <header className="cx-w-head">
      <h2>{title}</h2>
      <a href={href}>
        {link} <TbArrowRight aria-hidden="true" />
      </a>
    </header>
  )
}

function HabitsWidget() {
  const { life, lifeDispatch, today } = useAdmin()
  const habits = activeHabits(life)
  const done = doneCount(life, today)
  const full = Math.min(fullDayAt(life), Math.max(habits.length, 1))
  const pct = habits.length ? (done / habits.length) * 100 : 0

  return (
    <section className="cx-card cx-w" style={{ '--i': 0 }} aria-label="Habits">
      <Head title="Habits" href="#/habits/board" link="Board" />
      <div className="cx-w-big">
        <strong>
          <CountUp value={done} />
        </strong>
        <span>/{habits.length} today</span>
        <small>
          <TbFlame aria-hidden="true" /> {dayStreak(life, today)}
        </small>
      </div>
      <span className="cx-w-bar" role="img" aria-label={`${done} of ${habits.length} done`}>
        <i style={{ width: `${pct}%` }} />
        <b style={{ left: `${habits.length ? (full / habits.length) * 100 : 0}%` }} title={`Full day at ${full}`} />
      </span>
      <ul className="cx-w-habits">
        {habits.slice(0, 6).map((h) => {
          const on = isDone(life, h.id, today)
          return (
            <li key={h.id}>
              <button type="button" className={`cx-check is-small${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={`${h.name}: ${on ? 'done' : 'not done'}`} onClick={() => lifeDispatch({ type: 'HABIT_TOGGLE', id: h.id, date: today })}>
                <TbCheck aria-hidden="true" />
              </button>
              <span className={on ? 'is-done' : ''}>{h.name}</span>
            </li>
          )
        })}
        {!habits.length && <li className="cx-w-empty">No habits yet.</li>}
      </ul>
    </section>
  )
}

function JournalWidget() {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const [mood, setMood] = useState(0)
  const [text, setText] = useState('')
  const todays = life.journal.filter((e) => e.kind === 'entry' && e.date === today)
  const latest = [...life.journal].filter((e) => e.kind === 'entry').sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]

  const save = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    lifeDispatch({ type: 'JOURNAL_SAVE', entry: { id: uid(), kind: 'entry', date: today, mood, title: '', body: text.trim(), tags: [], updatedAt: new Date().toISOString() } })
    setText('')
    setMood(0)
    toast('Entry saved')
  }

  return (
    <section className="cx-card cx-w" style={{ '--i': 1 }} aria-label="Journal">
      <Head title="Journal" href="#/journal/entries" link="Open" />
      <p className="cx-w-line">
        {todays.length ? `${todays.length} ${todays.length === 1 ? 'entry' : 'entries'} today` : 'Nothing written yet today'} · streak <b>{journalStreak(life, today)}</b>
      </p>
      <form onSubmit={save} className="cx-w-form">
        <div className="cx-w-moods" role="group" aria-label="Mood">
          {MOODS.map((m) => (
            <button key={m.id} type="button" title={m.label} aria-pressed={mood === m.id} onClick={() => setMood(mood === m.id ? 0 : m.id)}>
              {m.emoji}
            </button>
          ))}
        </div>
        <textarea rows={3} aria-label="Quick journal note" placeholder="One line about today…" value={text} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="adm-btn is-primary" disabled={!text.trim()}>
          Save entry
        </button>
      </form>
      {latest && !text && <p className="cx-w-last">“{latest.body.length > 90 ? `${latest.body.slice(0, 90)}…` : latest.body}”</p>}
    </section>
  )
}

function MoneyWidget() {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const cur = life.currency
  const { income, spent } = monthTotals(life, monthOf(today))
  const [amount, setAmount] = useState('')
  const [payee, setPayee] = useState('')
  const total = Math.max(income, spent, 1)

  const add = (e) => {
    e.preventDefault()
    const v = Number(amount.replace(/,/g, ''))
    if (!(v > 0) || !life.accounts[0]) return
    lifeDispatch({ type: 'TX_ADD', tx: { id: uid(), accountId: life.accounts[0].id, date: today, payee: payee.trim() || 'Expense', category: 'other', amount: -v } })
    setAmount('')
    setPayee('')
    toast('Expense added')
  }

  return (
    <section className="cx-card cx-w" style={{ '--i': 2 }} aria-label="Money">
      <Head title="Money" href="#/money/overview" link="Overview" />
      <div className="cx-w-big is-money">
        <strong>
          <CountUp value={totalBalance(life)} format={(n) => formatMoney(Math.round(n), cur)} />
        </strong>
        <span>all accounts</span>
      </div>
      <div className="cx-w-flow">
        <span>
          <small>In this month</small>
          <b className="is-in">{formatMoney(income, cur)}</b>
          <i style={{ width: `${(income / total) * 100}%` }} />
        </span>
        <span>
          <small>Out this month</small>
          <b>{formatMoney(spent, cur)}</b>
          <i className="is-out" style={{ width: `${(spent / total) * 100}%` }} />
        </span>
      </div>
      <form onSubmit={add} className="cx-w-quick">
        <input aria-label="Payee" placeholder="Payee" value={payee} onChange={(e) => setPayee(e.target.value)} />
        <input aria-label="Amount" inputMode="decimal" placeholder={`Amount (${cur})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
        <button type="submit" className="adm-btn is-primary" disabled={!(Number(amount) > 0)}>
          Add
        </button>
      </form>
    </section>
  )
}

export default function LifeWidgets() {
  return (
    <div className="cx-widgets">
      <HabitsWidget />
      <JournalWidget />
      <MoneyWidget />
    </div>
  )
}
