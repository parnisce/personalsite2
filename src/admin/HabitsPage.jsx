import { useId, useMemo, useState } from 'react'
import { TbCheck, TbChevronLeft, TbChevronRight, TbFlame, TbPlus, TbTrash } from 'react-icons/tb'
import { CountUp, Empty, PageHead, Pills } from './cairn-ui'
import { useAdmin } from './ctx'
import Modal from './Modal'
import {
  AREAS,
  activeHabits,
  bestStreak,
  dayStreak,
  doneCount,
  fullDayAt,
  habitRate,
  habitStreak,
  isDone,
  lastDays,
} from './life'
import { addDays, shortDate, uid, weekDates } from './store'

const areaOf = (id) => AREAS.find((a) => a.id === id) ?? AREAS[0]
const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

// ---------------------------------------------------------------- the cairn

// One stone per habit done today. Each new stone drops onto the pile; the remaining slots show as
// dashed outlines, and a line marks where the day counts as full.
function Cairn({ habits, done, full, doneHabits }) {
  const total = habits.length
  const stones = Array.from({ length: total }, (_, i) => i)
  const widthAt = (i) => 82 - (i / Math.max(total, 1)) * 46 // widest at the bottom
  const step = Math.min(44, 250 / Math.max(total, 1))
  const heightPx = total * step + 40

  return (
    <div className={`cx-cairn${done >= full && total ? ' is-full' : ''}`} role="img" aria-label={`${done} of ${total} habits done today; ${full} make a full day`}>
      <div className="cx-cairn-count">
        <strong>
          <CountUp value={done} />
        </strong>
        <span>/{total}</span>
        <small>{done >= full ? 'A full day' : `${full - done} to a full day`}</small>
      </div>
      <div className="cx-cairn-stage" style={{ height: heightPx }}>
        <i className="cx-cairn-line" style={{ bottom: full * step + 8 }}>
          <b>Full at {full}</b>
        </i>
        {stones.map((i) => {
          const filled = i < done
          const habit = doneHabits[i]
          const color = habit ? areaOf(habit.area).color : 'var(--accent)'
          return (
            <span
              key={`${i}-${filled ? 'on' : 'off'}`}
              className={`cx-stone${filled ? ' is-solid' : ''}`}
              style={{ bottom: i * step + 4, width: `${widthAt(i)}%`, height: step * 0.92, '--t': color, '--i': i }}
            />
          )
        })}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- editor

function HabitModal({ habit, onSave, onDelete, onClose }) {
  const base = useId()
  const [name, setName] = useState(habit?.name ?? '')
  const [area, setArea] = useState(habit?.area ?? 'body')
  const [time, setTime] = useState(habit?.time ?? 'Morning')
  const [target, setTarget] = useState(habit?.target ?? 7)
  const [error, setError] = useState('')
  const dirty = habit ? name !== habit.name || area !== habit.area || time !== habit.time || target !== habit.target : name.trim() !== ''

  const submit = (e) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Give the habit a name.')
      return
    }
    onSave({ id: habit?.id ?? uid(), name: name.trim(), area, time, target: Number(target), createdAt: habit?.createdAt, archived: habit?.archived ?? false }, !habit)
  }

  return (
    <Modal
      title={habit ? 'Edit habit' : 'New habit'}
      size="sm"
      dirty={dirty}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          {habit && (
            <button type="button" className="adm-btn is-danger" onClick={() => onDelete(habit)}>
              <TbTrash aria-hidden="true" /> Delete
            </button>
          )}
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            {habit ? 'Save' : 'Add habit'}
          </button>
        </>
      )}
    >
      <div className="adm-field">
        <label htmlFor={`${base}-name`}>Habit</label>
        <input id={`${base}-name`} data-autofocus value={name} placeholder="e.g. Stretch for 10 minutes" aria-invalid={error ? 'true' : undefined} onChange={(e) => (setName(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-area`}>Area</label>
        <select id={`${base}-area`} value={area} onChange={(e) => setArea(e.target.value)}>
          {AREAS.map((a) => (
            <option key={a.id} value={a.id}>
              {a.label}
            </option>
          ))}
        </select>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-time`}>Part of the day</label>
        <select id={`${base}-time`} value={time} onChange={(e) => setTime(e.target.value)}>
          {['Morning', 'Afternoon', 'Evening', 'Anytime'].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-target`}>Days per week</label>
        <input id={`${base}-target`} type="number" min="1" max="7" value={target} onChange={(e) => setTarget(e.target.value)} />
      </div>
    </Modal>
  )
}

export function HabitEditor({ editing, onClose }) {
  const { life, lifeDispatch, toast } = useAdmin()
  const habit = editing.id ? life.habits.find((h) => h.id === editing.id) : null
  return (
    <HabitModal
      key={editing.id ?? 'new'}
      habit={habit}
      onClose={onClose}
      onSave={(draft, isNew) => {
        lifeDispatch(isNew ? { type: 'HABIT_ADD', habit: { ...draft, createdAt: new Date().toISOString().slice(0, 10) } } : { type: 'HABIT_UPDATE', id: draft.id, patch: draft })
        toast(isNew ? 'Habit added' : 'Changes saved')
        onClose()
      }}
      onDelete={(h) => {
        if (!window.confirm(`Delete “${h.name}” and its history?`)) return
        lifeDispatch({ type: 'HABIT_DELETE', id: h.id })
        toast('Habit deleted')
        onClose()
      }}
    />
  )
}

// ---------------------------------------------------------------- board

function Board({ edit }) {
  const { life, lifeDispatch, today } = useAdmin()
  const [area, setArea] = useState('all')
  const [offset, setOffset] = useState(0) // weeks back
  const days = weekDates(addDays(today, offset * 7))
  const habits = activeHabits(life).filter((h) => area === 'all' || h.area === area)

  if (!activeHabits(life).length) return <Empty title="No habits yet">Add your first habit to start building a streak.</Empty>

  return (
    <section className="cx-card cx-board">
      <div className="cx-board-bar">
        <Pills label="Area" value={area} onChange={setArea} options={[{ id: 'all', label: 'All' }, ...AREAS]} />
        <div className="cx-weeknav">
          <button type="button" className="adm-icon-btn" aria-label="Previous week" onClick={() => setOffset((o) => o - 1)}>
            <TbChevronLeft aria-hidden="true" />
          </button>
          <span>{offset === 0 ? 'This week' : `${shortDate(days[0])} – ${shortDate(days[6])}`}</span>
          <button type="button" className="adm-icon-btn" aria-label="Next week" disabled={offset >= 0} onClick={() => setOffset((o) => Math.min(0, o + 1))}>
            <TbChevronRight aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="cx-grid" role="grid" aria-label="Habits this week">
        <div className="cx-grid-row is-head" role="row">
          <span role="columnheader">Habit</span>
          {days.map((d, i) => (
            <span key={d} role="columnheader" className={d === today ? 'is-today' : ''}>
              {DAY_SHORT[i]}
              <b>{Number(d.slice(8))}</b>
            </span>
          ))}
          <span role="columnheader" className="cx-grid-streak">
            Streak
          </span>
        </div>
        {habits.map((h, row) => {
          const a = areaOf(h.area)
          const streak = habitStreak(life, h.id, today)
          return (
            <div className="cx-grid-row" role="row" key={h.id} style={{ '--row': row, '--t': a.color }}>
              <button type="button" role="rowheader" className="cx-grid-name" onClick={() => edit(h.id)}>
                <i aria-hidden="true" />
                <span>
                  <strong>{h.name}</strong>
                  <small>
                    {a.label}
                    {h.time ? ` · ${h.time}` : ''}
                  </small>
                </span>
              </button>
              {days.map((d) => {
                const on = isDone(life, h.id, d)
                const future = d > today
                return (
                  <span role="gridcell" key={d}>
                    <button
                      type="button"
                      className={`cx-check${on ? ' is-on' : ''}`}
                      disabled={future}
                      aria-pressed={on}
                      aria-label={`${h.name}, ${d}: ${on ? 'done' : 'not done'}`}
                      onClick={() => lifeDispatch({ type: 'HABIT_TOGGLE', id: h.id, date: d })}
                    >
                      <TbCheck aria-hidden="true" />
                    </button>
                  </span>
                )
              })}
              <span role="gridcell" className="cx-grid-streak">
                <TbFlame aria-hidden="true" /> {streak}
              </span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- streaks

function Streaks({ edit }) {
  const { life, today } = useAdmin()
  const habits = activeHabits(life)
  const span = lastDays(today, 28)
  if (!habits.length) return <Empty title="No habits yet">Add a habit and tick it off to see streaks here.</Empty>

  return (
    <div className="cx-streaks">
      {habits.map((h, i) => {
        const a = areaOf(h.area)
        return (
          <button type="button" key={h.id} className="cx-card cx-streak" style={{ '--i': i, '--t': a.color }} onClick={() => edit(h.id)}>
            <span className="cx-streak-top">
              <i aria-hidden="true" />
              <span>
                <strong>{h.name}</strong>
                <small>{a.label}</small>
              </span>
            </span>
            <span className="cx-streak-nums">
              <span>
                <b>
                  <CountUp value={habitStreak(life, h.id, today)} />
                </b>
                <small>Current</small>
              </span>
              <span>
                <b>
                  <CountUp value={bestStreak(life, h.id)} />
                </b>
                <small>Best</small>
              </span>
              <span>
                <b>{habitRate(life, h.id, today)}%</b>
                <small>28 days</small>
              </span>
            </span>
            <span className="cx-dots" aria-hidden="true">
              {span.map((d, k) => (
                <i key={d} className={isDone(life, h.id, d) ? 'is-on' : ''} style={{ '--k': k }} />
              ))}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- page

export default function HabitsPage({ section }) {
  const { life, today, editHabit, newHabit } = useAdmin()
  const habits = useMemo(() => activeHabits(life), [life])
  const done = doneCount(life, today)
  const full = Math.min(fullDayAt(life), Math.max(habits.length, 1))
  const doneHabits = habits.filter((h) => isDone(life, h.id, today))
  const streak = dayStreak(life, today)

  return (
    <div className="cx-page">
      <PageHead
        title="Habits"
        sub={
          <>
            {habits.length} active · today {done} of {habits.length} done · streak <strong>{streak} {streak === 1 ? 'day' : 'days'}</strong>
          </>
        }
      >
        <button type="button" className="adm-btn is-primary" onClick={newHabit}>
          <TbPlus aria-hidden="true" /> New habit
        </button>
      </PageHead>

      {section === 'board' && (
        <div className="cx-split">
          <section className="cx-card cx-cairn-card">
            <h2>Today’s cairn</h2>
            <p className="cx-card-sub">One stone per habit. 80% of them make a full day.</p>
            <Cairn habits={habits} done={done} full={full} doneHabits={doneHabits} />
          </section>
          <Board edit={editHabit} />
        </div>
      )}
      {section === 'streaks' && <Streaks edit={editHabit} />}
    </div>
  )
}
