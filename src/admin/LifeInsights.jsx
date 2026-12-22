import { useMemo, useState } from 'react'
import { CountUp, PageHead, Pills } from './cairn-ui'
import { useAdmin } from './ctx'
import { AREAS, activeHabits, bestStreak, categoryOf, doneCount, isTransfer, formatMoney, habitRate, monthName, monthOf } from './life'
import { addDays, shortDate, weekdayIndex } from './store'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const FULL_WEEKDAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays']
const mondayOf = (d) => addDays(d, -weekdayIndex(d))

// Monday dates of the last `n` weeks, oldest first (the last one is this week).
const lastWeeks = (today, n) => Array.from({ length: n }, (_, i) => addDays(mondayOf(today), -7 * (n - 1 - i)))

// ---------------------------------------------------------------- charts

// A line with a soft fill under it. It draws itself in; each point has a hover label.
function LineChart({ values, labels, format, ticks }) {
  const W = 720
  const H = 250
  const pad = { l: 46, r: 12, t: 14, b: 28 }
  const max = Math.max(...ticks)
  const min = Math.min(...ticks)
  const x = (i) => pad.l + (values.length === 1 ? (W - pad.l - pad.r) / 2 : (i / (values.length - 1)) * (W - pad.l - pad.r))
  const y = (v) => pad.t + (1 - (v - min) / (max - min || 1)) * (H - pad.t - pad.b)
  const pts = values.map((v, i) => [x(i), y(v)])
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ')
  const area = `${line} L${pts.at(-1)[0]} ${H - pad.b} L${pts[0][0]} ${H - pad.b} Z`
  const step = Math.max(1, Math.ceil(values.length / 6))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="cx-linechart" role="img" aria-label={`Chart: ${values.map((v, i) => `${labels[i]} ${format(v)}`).join(', ')}`}>
      <defs>
        <linearGradient id="cx-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--accent)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="cx-chart-axis" />
          <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="cx-chart-label">
            {format(t)}
          </text>
        </g>
      ))}
      <path d={area} fill="url(#cx-area)" className="cx-line-area" />
      <path d={line} className="cx-line" pathLength="1" />
      {pts.map(([px, py], i) => (
        <g key={labels[i]}>
          <circle cx={px} cy={py} r={i === pts.length - 1 ? 5 : 3.5} className={`cx-dot${i === pts.length - 1 ? ' is-last' : ''}`} style={{ '--k': i }}>
            <title>{`${labels[i]}: ${format(values[i])}`}</title>
          </circle>
          {(i % step === 0 || i === pts.length - 1) && (
            <text x={px} y={H - 8} textAnchor="middle" className="cx-chart-label">
              {labels[i]}
            </text>
          )}
        </g>
      ))}
    </svg>
  )
}

// Horizontal rows: a label, a bar that fills, and a figure.
function BarRows({ rows }) {
  return (
    <ul className="cx-rows">
      {rows.map((r, i) => (
        <li key={r.id} style={{ '--i': i, '--t': r.color ?? 'var(--accent)' }}>
          <span className="cx-rows-name">
            <i aria-hidden="true" />
            {r.label}
          </span>
          <span className="cx-rows-bar" role="presentation">
            <i style={{ width: `${Math.max(2, r.pct)}%` }} />
          </span>
          <b>{r.text}</b>
        </li>
      ))}
    </ul>
  )
}

function Stat({ label, value, note }) {
  return (
    <div className="cx-stat">
      <small>{label}</small>
      <b>{value}</b>
      {note && <span>{note}</span>}
    </div>
  )
}

// ---------------------------------------------------------------- habits

function HabitInsights() {
  const { life, today } = useAdmin()
  const [weeks, setWeeks] = useState('8')
  const habits = activeHabits(life)

  const data = useMemo(() => {
    const n = Number(weeks)
    const mondays = lastWeeks(today, n)
    const perWeek = mondays.map((m) => {
      const days = Array.from({ length: 7 }, (_, i) => addDays(m, i)).filter((d) => d <= today)
      const possible = days.length * habits.length
      const ticks = days.reduce((s, d) => s + doneCount(life, d), 0)
      return { m, pct: possible ? Math.round((ticks / possible) * 100) : 0 }
    })
    // By weekday, over the whole range.
    const start = mondays[0]
    const weekday = Array.from({ length: 7 }, () => ({ ticks: 0, days: 0 }))
    for (let d = start; d <= today; d = addDays(d, 1)) {
      const w = weekdayIndex(d)
      weekday[w].days += 1
      weekday[w].ticks += doneCount(life, d)
    }
    const dayPct = weekday.map((w) => (w.days && habits.length ? Math.round((w.ticks / (w.days * habits.length)) * 100) : 0))
    const span = n * 7
    const perHabit = habits
      .map((h) => ({ h, rate: habitRate(life, h.id, today, span), best: bestStreak(life, h.id) }))
      .sort((a, b) => b.rate - a.rate)
    const byArea = AREAS.map((a) => {
      const list = habits.filter((h) => h.area === a.id)
      const rate = list.length ? Math.round(list.reduce((s, h) => s + habitRate(life, h.id, today, span), 0) / list.length) : null
      return { ...a, rate, count: list.length }
    }).filter((a) => a.rate !== null)
    const totalTicks = perWeek.length ? Object.values(life.checks).reduce((s, ids) => s + ids.length, 0) : 0
    return { perWeek, dayPct, perHabit, byArea, totalTicks, span }
  }, [life, habits, today, weeks])

  if (!habits.length) return <p className="cx-card cx-insight-empty">Add a habit and tick it off for a few days to see insights here.</p>

  const now = data.perWeek.at(-1).pct
  const first = data.perWeek[0].pct
  const diff = now - first
  const best = data.dayPct.indexOf(Math.max(...data.dayPct))
  const worst = data.dayPct.indexOf(Math.min(...data.dayPct))
  const top = data.perHabit[0]
  const low = data.perHabit.at(-1)
  const labels = data.perWeek.map((w) => shortDate(w.m))

  return (
    <>
      <div className="cx-insight-bar">
        <Pills label="Range" value={weeks} onChange={setWeeks} options={[{ id: '4', label: '4 weeks' }, { id: '8', label: '8 weeks' }, { id: '16', label: '16 weeks' }]} />
      </div>

      <section className="cx-card cx-hero">
        <div className="cx-hero-fig">
          <strong>
            <CountUp value={now} />%
          </strong>
          <span>this week</span>
          <p>
            of habits done
            {data.perWeek.length > 1 && (
              <>
                {' '}
                · <em className={diff >= 0 ? 'is-up' : 'is-down'}>{diff >= 0 ? 'up' : 'down'} from {first}%</em> {weeks} weeks ago
              </>
            )}
          </p>
        </div>
        <LineChart values={data.perWeek.map((w) => w.pct)} labels={labels} format={(v) => `${Math.round(v)}%`} ticks={[0, 25, 50, 75, 100]} />
      </section>

      <div className="cx-insight-grid">
        <section className="cx-card">
          <h2>By weekday</h2>
          <p className="cx-card-sub">
            {FULL_WEEKDAYS[best]} hold best ({data.dayPct[best]}%); {FULL_WEEKDAYS[worst]} slip ({data.dayPct[worst]}%)
          </p>
          <div className="cx-weekday">
            {data.dayPct.map((p, i) => (
              <span key={WEEKDAYS[i]} className={i === best ? 'is-best' : i === worst ? 'is-worst' : ''} style={{ '--i': i }}>
                <i style={{ height: `${Math.max(4, p)}%` }} title={`${WEEKDAYS[i]}: ${p}%`} />
                <small>{WEEKDAYS[i]}</small>
                <b>{p}%</b>
              </span>
            ))}
          </div>
        </section>

        <section className="cx-card">
          <h2>Habit by habit</h2>
          <p className="cx-card-sub">
            Completion over the last {data.span} days · strongest: {top.h.name}
            {data.perHabit.length > 1 ? `; weakest: ${low.h.name}` : ''}
          </p>
          <BarRows rows={data.perHabit.map(({ h, rate }) => ({ id: h.id, label: h.name, pct: rate, text: `${rate}%`, color: AREAS.find((a) => a.id === h.area)?.color }))} />
        </section>

        <section className="cx-card">
          <h2>By area</h2>
          <p className="cx-card-sub">Average completion for each part of your life</p>
          <BarRows rows={data.byArea.map((a) => ({ id: a.id, label: a.label, pct: a.rate, text: `${a.rate}%`, color: a.color }))} />
        </section>

        <section className="cx-card cx-stats">
          <h2>At a glance</h2>
          <div>
            <Stat label="Total ticks" value={data.totalTicks.toLocaleString('en-US')} note="all time" />
            <Stat label="Best streak" value={`${Math.max(0, ...data.perHabit.map((p) => p.best))} days`} note={data.perHabit.slice().sort((a, b) => b.best - a.best)[0]?.h.name} />
            <Stat label="Full days" value={Object.keys(life.checks).filter((d) => d <= today && doneCount(life, d) >= Math.ceil(habits.length * 0.8)).length} note="80% or more done" />
          </div>
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- money

const MEASURES = [
  { id: 'spent', label: 'Spending' },
  { id: 'income', label: 'Income' },
  { id: 'net', label: 'Net' },
]

function MoneyInsights() {
  const { life, today } = useAdmin()
  const cur = life.currency
  const [measure, setMeasure] = useState('spent')
  const [weeks, setWeeks] = useState('8')

  const data = useMemo(() => {
    const n = Number(weeks)
    const mondays = lastWeeks(today, n)
    const start = mondays[0]
    const inRange = life.transactions.filter((t) => t.date >= start && t.date <= today && !isTransfer(t))
    const perWeek = mondays.map((m) => {
      const end = addDays(m, 6)
      let income = 0
      let spent = 0
      for (const t of inRange) {
        if (t.date < m || t.date > end) continue
        if (t.amount > 0) income += t.amount
        else spent += -t.amount
      }
      return { m, income, spent, net: income - spent }
    })
    const byCat = {}
    const byPayee = {}
    let income = 0
    let spent = 0
    let biggest = null
    for (const t of inRange) {
      if (t.amount > 0) income += t.amount
      else {
        spent += -t.amount
        byCat[t.category] = (byCat[t.category] ?? 0) + -t.amount
        byPayee[t.payee] = (byPayee[t.payee] ?? 0) + -t.amount
        if (!biggest || -t.amount > -biggest.amount) biggest = t
      }
    }
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1])
    const payees = Object.entries(byPayee).sort((a, b) => b[1] - a[1]).slice(0, 5)
    const weekdaySpend = Array.from({ length: 7 }, () => 0)
    for (const t of inRange) if (t.amount < 0) weekdaySpend[weekdayIndex(t.date)] += -t.amount
    return { perWeek, cats, payees, income, spent, biggest, weekdaySpend, n }
  }, [life.transactions, today, weeks])

  if (!life.transactions.length) return <p className="cx-card cx-insight-empty">Add a few expenses and income to see spending insights here.</p>

  const values = data.perWeek.map((w) => w[measure])
  const maxV = Math.max(1, ...values.map(Math.abs))
  const nice = (v) => {
    const mag = 10 ** Math.floor(Math.log10(v))
    return Math.ceil(v / mag) * mag
  }
  const top = nice(maxV)
  const lo = measure === 'net' && Math.min(...values) < 0 ? -nice(Math.abs(Math.min(...values))) : 0
  const ticks = [lo, lo + (top - lo) / 4, lo + (top - lo) / 2, lo + ((top - lo) * 3) / 4, top]
  const labels = data.perWeek.map((w) => shortDate(w.m))
  const thisWeek = values.at(-1)
  const avg = values.reduce((a, b) => a + b, 0) / values.length
  const saveRate = data.income ? Math.round(((data.income - data.spent) / data.income) * 100) : null
  const topCat = data.cats[0]
  const peakDay = data.weekdaySpend.indexOf(Math.max(...data.weekdaySpend))
  const compact = (v) => formatMoney(Math.round(v), cur)
  const catRows = data.cats.map(([id, v]) => {
    const c = categoryOf(id)
    return { id, label: c.label, pct: (v / data.spent) * 100, text: `${compact(v)} · ${Math.round((v / data.spent) * 100)}%`, color: c.color }
  })

  return (
    <>
      <div className="cx-insight-bar">
        <Pills label="Measure" value={measure} onChange={setMeasure} options={MEASURES} />
        <Pills label="Range" value={weeks} onChange={setWeeks} options={[{ id: '4', label: '4 weeks' }, { id: '8', label: '8 weeks' }, { id: '16', label: '16 weeks' }]} />
      </div>

      <section className="cx-card cx-hero">
        <div className="cx-hero-fig">
          <strong>
            <CountUp value={thisWeek} format={(n) => formatMoney(Math.round(n), cur)} />
          </strong>
          <span>this week</span>
          <p>
            {MEASURES.find((m) => m.id === measure).label.toLowerCase()} · average <b>{compact(avg)}</b> a week over {weeks} weeks
          </p>
        </div>
        <LineChart values={values} labels={labels} format={(v) => (Math.abs(v) >= 1000 ? `${formatMoney(Math.round(v / 100) / 10, cur)}k` : compact(v))} ticks={ticks} />
      </section>

      <div className="cx-insight-grid">
        <section className="cx-card">
          <h2>Where it goes</h2>
          <p className="cx-card-sub">{topCat ? `${categoryOf(topCat[0]).label} is the biggest share of spending` : 'No spending in this range'}</p>
          {catRows.length ? <BarRows rows={catRows} /> : null}
        </section>

        <section className="cx-card">
          <h2>By weekday</h2>
          <p className="cx-card-sub">{data.spent ? `${FULL_WEEKDAYS[peakDay]} are your biggest spending day` : 'No spending in this range'}</p>
          <div className="cx-weekday">
            {data.weekdaySpend.map((v, i) => {
              const m = Math.max(1, ...data.weekdaySpend)
              return (
                <span key={WEEKDAYS[i]} className={i === peakDay && v > 0 ? 'is-worst' : ''} style={{ '--i': i }}>
                  <i style={{ height: `${Math.max(4, (v / m) * 100)}%` }} title={`${WEEKDAYS[i]}: ${compact(v)}`} />
                  <small>{WEEKDAYS[i]}</small>
                  <b>{compact(v)}</b>
                </span>
              )
            })}
          </div>
        </section>

        <section className="cx-card">
          <h2>Top payees</h2>
          <p className="cx-card-sub">Where the most money went in this range</p>
          {data.payees.length ? <BarRows rows={data.payees.map(([name, v]) => ({ id: name, label: name, pct: (v / data.payees[0][1]) * 100, text: compact(v) }))} /> : null}
        </section>

        <section className="cx-card cx-stats">
          <h2>At a glance</h2>
          <div>
            <Stat label="Income" value={compact(data.income)} note={`${weeks} weeks`} />
            <Stat label="Spent" value={compact(data.spent)} note={`${compact(data.spent / Number(weeks))} a week`} />
            <Stat label="Saved" value={saveRate === null ? '–' : `${saveRate}%`} note={saveRate === null ? 'no income yet' : 'of income kept'} />
            <Stat label="Biggest expense" value={data.biggest ? compact(-data.biggest.amount) : '–'} note={data.biggest?.payee} />
          </div>
          <p className="cx-card-sub">
            {monthName(monthOf(today))} so far · {life.goals.length} {life.goals.length === 1 ? 'goal' : 'goals'} tracked
          </p>
        </section>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- page

export default function LifeInsights({ section }) {
  return (
    <div className="cx-page">
      <PageHead title="Insights" sub={section === 'habits' ? 'How consistent you are, and when it slips' : 'Where your money comes from and where it goes'} />
      {section === 'habits' ? <HabitInsights /> : <MoneyInsights />}
    </div>
  )
}
