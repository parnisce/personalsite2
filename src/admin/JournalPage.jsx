import { useId, useMemo, useState } from 'react'
import { TbBook2, TbFlame, TbPencil, TbSearch, TbTrash } from 'react-icons/tb'
import { CountUp, Empty, PageHead, Pills } from './cairn-ui'
import { useAdmin } from './ctx'
import Modal from './Modal'
import { JOURNAL_PROMPTS, MOODS, activeHabits, doneCount, journalStreak, wordCount } from './life'
import { addDays, parseDate, shortDate, uid, weekDates, weekdayIndex } from './store'

const moodOf = (id) => MOODS.find((m) => m.id === id)
const longDay = (date) => parseDate(date)?.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) ?? date

function MoodPicker({ value, onChange }) {
  return (
    <div className="cx-moods" role="group" aria-label="Mood">
      {MOODS.map((m) => (
        <button key={m.id} type="button" aria-pressed={value === m.id} title={m.label} onClick={() => onChange(value === m.id ? 0 : m.id)}>
          <span aria-hidden="true">{m.emoji}</span>
          <small>{m.label}</small>
        </button>
      ))}
    </div>
  )
}

const parseTags = (text) => [...new Set(text.split(',').map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 8)

// ---------------------------------------------------------------- editor modal

function EntryModal({ entry, onSave, onDelete, onClose }) {
  const base = useId()
  const [date, setDate] = useState(entry.date)
  const [mood, setMood] = useState(entry.mood)
  const [title, setTitle] = useState(entry.title)
  const [body, setBody] = useState(entry.body)
  const [tags, setTags] = useState(entry.tags.join(', '))
  const [error, setError] = useState('')
  const dirty = date !== entry.date || mood !== entry.mood || title !== entry.title || body !== entry.body || tags !== entry.tags.join(', ')

  const submit = (e) => {
    e.preventDefault()
    if (!body.trim()) {
      setError('Write a few words first.')
      return
    }
    onSave({ ...entry, date, mood, title: title.trim(), body: body.trim(), tags: parseTags(tags), updatedAt: new Date().toISOString() })
  }

  return (
    <Modal
      title="Journal entry"
      subtitle={longDay(date)}
      dirty={dirty}
      onClose={onClose}
      onSubmit={submit}
      footer={({ requestClose }) => (
        <>
          <button type="button" className="adm-btn is-danger" onClick={() => onDelete(entry)}>
            <TbTrash aria-hidden="true" /> Delete
          </button>
          <span className="adm-spacer" />
          <button type="button" className="adm-btn is-ghost" onClick={requestClose}>
            Cancel
          </button>
          <button type="submit" className="adm-btn is-primary">
            Save
          </button>
        </>
      )}
    >
      <MoodPicker value={mood} onChange={setMood} />
      <div className="adm-field">
        <label htmlFor={`${base}-title`}>Title (optional)</label>
        <input id={`${base}-title`} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-body`}>Entry</label>
        <textarea id={`${base}-body`} data-autofocus rows={9} value={body} aria-invalid={error ? 'true' : undefined} onChange={(e) => (setBody(e.target.value), setError(''))} />
        {error && <p className="adm-error">{error}</p>}
        <small className="cx-count">{wordCount(body)} words</small>
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-tags`}>Tags (comma separated)</label>
        <input id={`${base}-tags`} value={tags} placeholder="work, family, ideas" onChange={(e) => setTags(e.target.value)} />
      </div>
      <div className="adm-field">
        <label htmlFor={`${base}-date`}>Date</label>
        <input id={`${base}-date`} type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------- composer

function Composer() {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const base = useId()
  const prompt = JOURNAL_PROMPTS[Math.floor((Date.parse(today) / 86400000) % JOURNAL_PROMPTS.length) || 0]
  const [mood, setMood] = useState(0)
  const [body, setBody] = useState('')
  const [tags, setTags] = useState('')
  const [saved, setSaved] = useState(0)
  const todays = life.journal.filter((e) => e.date === today && e.kind === 'entry').length

  const save = (e) => {
    e.preventDefault()
    if (!body.trim()) return
    lifeDispatch({
      type: 'JOURNAL_SAVE',
      entry: { id: uid(), kind: 'entry', date: today, mood, title: '', body: body.trim(), tags: parseTags(tags), updatedAt: new Date().toISOString() },
    })
    setBody('')
    setTags('')
    setMood(0)
    setSaved((n) => n + 1)
    toast('Entry saved')
  }

  return (
    <form className="cx-card cx-composer" onSubmit={save}>
      <div className="cx-composer-top">
        <div>
          <h2>{longDay(today)}</h2>
          <p className="cx-card-sub">{todays ? `${todays} ${todays === 1 ? 'entry' : 'entries'} today` : 'Nothing written yet today'}</p>
        </div>
        <MoodPicker value={mood} onChange={setMood} />
      </div>
      <label className="cx-prompt" htmlFor={`${base}-body`}>
        <TbPencil aria-hidden="true" /> {prompt}
      </label>
      <textarea id={`${base}-body`} rows={5} value={body} placeholder="Start writing…" onChange={(e) => setBody(e.target.value)} />
      <div className="cx-composer-foot">
        <input aria-label="Tags (comma separated)" placeholder="Tags: work, ideas" value={tags} onChange={(e) => setTags(e.target.value)} />
        <small>{wordCount(body)} words</small>
        <button type="submit" className="adm-btn is-primary" disabled={!body.trim()} key={saved}>
          Save entry
        </button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------- mood map

// Four weeks of mood, one square per day. Brighter means a better day; gaps are days with no mood.
function MoodMap() {
  const { life, today } = useAdmin()
  const start = addDays(today, -(weekdayIndex(today) + 21))
  const days = Array.from({ length: 28 }, (_, i) => addDays(start, i))
  const byDay = {}
  for (const e of life.journal) if (e.kind === 'entry' && e.mood) (byDay[e.date] ??= []).push(e.mood)
  const avgOf = (d) => (byDay[d] ? byDay[d].reduce((a, b) => a + b, 0) / byDay[d].length : 0)
  const rated = days.filter((d) => byDay[d])
  const overall = rated.length ? rated.reduce((s, d) => s + avgOf(d), 0) / rated.length : 0

  return (
    <section className="cx-card cx-moodmap">
      <header>
        <div>
          <h2>Mood, four weeks</h2>
          <p className="cx-card-sub">Gaps are days without a rating</p>
        </div>
        <b>{overall ? overall.toFixed(1) : '–'}</b>
      </header>
      <div className="cx-moodgrid" role="img" aria-label={`Mood over the last four weeks, average ${overall ? overall.toFixed(1) : 'none'} of 5`}>
        {days.map((d, i) => {
          const v = avgOf(d)
          return <i key={d} className={`${d === today ? 'is-today' : ''}${d > today ? ' is-future' : ''}`} title={`${shortDate(d)}${v ? `: ${v.toFixed(1)}` : ''}`} style={{ '--k': i, '--m': v ? (v - 1) / 4 : -1 }} />
        })}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- entries

function Entries() {
  const { life, editEntry } = useAdmin()
  const [query, setQuery] = useState('')
  const [moodFilter, setMoodFilter] = useState('all')
  const entries = useMemo(
    () =>
      life.journal
        .filter((e) => e.kind === 'entry')
        .filter((e) => moodFilter === 'all' || e.mood === Number(moodFilter))
        .filter((e) => !query.trim() || `${e.title} ${e.body} ${e.tags.join(' ')}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => (a.date === b.date ? (a.updatedAt < b.updatedAt ? 1 : -1) : a.date < b.date ? 1 : -1)),
    [life.journal, query, moodFilter],
  )
  const groups = useMemo(() => {
    const map = new Map()
    for (const e of entries) map.set(e.date, [...(map.get(e.date) ?? []), e])
    return [...map]
  }, [entries])

  return (
    <section className="cx-entries">
      <MoodMap />
      <div className="cx-entries-bar">
        <label className="cx-search">
          <TbSearch aria-hidden="true" />
          <input type="search" placeholder="Search entries" aria-label="Search entries" value={query} onChange={(e) => setQuery(e.target.value)} />
        </label>
        <Pills label="Mood" value={moodFilter} onChange={setMoodFilter} options={[{ id: 'all', label: 'All' }, ...MOODS.map((m) => ({ id: String(m.id), label: m.emoji }))]} />
      </div>
      {!groups.length && <Empty icon={TbBook2} title={life.journal.length ? 'Nothing matches' : 'Your journal is empty'}>{life.journal.length ? 'Try a different search or mood.' : 'Write your first entry above.'}</Empty>}
      {groups.map(([date, list], g) => (
        <div key={date} className="cx-day" style={{ '--g': g }}>
          <h3>{longDay(date)}</h3>
          {list.map((e) => (
            <button type="button" key={e.id} className="cx-card cx-entry" onClick={() => editEntry(e.id)}>
              <span className="cx-entry-mood" aria-label={moodOf(e.mood)?.label ?? 'No mood'}>
                {moodOf(e.mood)?.emoji ?? '·'}
              </span>
              <span className="cx-entry-body">
                {e.title && <strong>{e.title}</strong>}
                <span>{e.body}</span>
                <small>
                  {wordCount(e.body)} words
                  {e.tags.map((t) => ` · #${t}`)}
                </small>
              </span>
            </button>
          ))}
        </div>
      ))}
    </section>
  )
}

// ---------------------------------------------------------------- weekly reviews

function Reviews() {
  const { life, lifeDispatch, today, toast } = useAdmin()
  const weeks = Array.from({ length: 6 }, (_, i) => weekDates(addDays(today, -7 * i)))
  const habits = activeHabits(life)

  return (
    <div className="cx-reviews">
      {weeks.map((days, i) => {
        const monday = days[0]
        const inWeek = life.journal.filter((e) => e.kind === 'entry' && e.date >= days[0] && e.date <= days[6])
        const moods = inWeek.filter((e) => e.mood)
        const avg = moods.length ? moods.reduce((s, e) => s + e.mood, 0) / moods.length : 0
        const elapsed = days.filter((d) => d <= today)
        const ticks = elapsed.reduce((s, d) => s + doneCount(life, d), 0)
        const possible = elapsed.length * habits.length
        const rate = possible ? Math.round((ticks / possible) * 100) : 0
        const review = life.journal.find((e) => e.kind === 'review' && e.date === monday)
        return <ReviewCard key={monday} index={i} monday={monday} sunday={days[6]} entries={inWeek.length} words={inWeek.reduce((s, e) => s + wordCount(e.body), 0)} avg={avg} rate={rate} review={review} onSave={(body) => {
          lifeDispatch({ type: 'JOURNAL_SAVE', entry: { id: review?.id ?? uid(), kind: 'review', date: monday, mood: 0, title: 'Weekly review', body, tags: ['review'], updatedAt: new Date().toISOString() } })
          toast('Review saved')
        }} />
      })}
    </div>
  )
}

function ReviewCard({ index, monday, sunday, entries, words, avg, rate, review, onSave }) {
  const base = useId()
  const [text, setText] = useState(review?.body ?? '')
  const dirty = text.trim() !== (review?.body ?? '')
  return (
    <section className="cx-card cx-review" style={{ '--i': index }}>
      <header>
        <h2>{index === 0 ? 'This week' : `${shortDate(monday)} – ${shortDate(sunday)}`}</h2>
        <span className="cx-card-sub">{index === 0 ? `${shortDate(monday)} – ${shortDate(sunday)}` : 'Week review'}</span>
      </header>
      <dl className="cx-review-stats">
        <div>
          <dt>Entries</dt>
          <dd>
            <CountUp value={entries} />
          </dd>
        </div>
        <div>
          <dt>Words</dt>
          <dd>
            <CountUp value={words} />
          </dd>
        </div>
        <div>
          <dt>Avg mood</dt>
          <dd>{avg ? `${MOODS[Math.round(avg) - 1].emoji} ${avg.toFixed(1)}` : '–'}</dd>
        </div>
        <div>
          <dt>Habits</dt>
          <dd>{rate}%</dd>
        </div>
      </dl>
      <label htmlFor={`${base}-r`} className="adm-visually-hidden">
        Reflection for the week of {shortDate(monday)}
      </label>
      <textarea id={`${base}-r`} rows={3} value={text} placeholder="What worked, what didn’t, what changes next week?" onChange={(e) => setText(e.target.value)} />
      {dirty && (
        <button type="button" className="adm-btn is-primary" disabled={!text.trim()} onClick={() => onSave(text.trim())}>
          Save review
        </button>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- page

export function EntryEditor({ editing, onClose }) {
  const { life, lifeDispatch, toast } = useAdmin()
  const entry = life.journal.find((e) => e.id === editing.id)
  if (!entry) return null
  return (
    <EntryModal
      key={entry.id}
      entry={entry}
      onClose={onClose}
      onSave={(next) => {
        lifeDispatch({ type: 'JOURNAL_SAVE', entry: next })
        toast('Entry saved')
        onClose()
      }}
      onDelete={(e) => {
        lifeDispatch({ type: 'JOURNAL_DELETE', id: e.id })
        onClose()
        toast('Entry deleted', { label: 'Undo', run: () => lifeDispatch({ type: 'JOURNAL_RESTORE', entry: e }) })
      }}
    />
  )
}

export default function JournalPage({ section }) {
  const { life, today } = useAdmin()
  const streak = journalStreak(life, today)
  const count = life.journal.filter((e) => e.kind === 'entry').length

  return (
    <div className="cx-page">
      <PageHead
        title="Journal"
        sub={
          <>
            {count} {count === 1 ? 'entry' : 'entries'} · writing streak{' '}
            <strong>
              <TbFlame aria-hidden="true" className="cx-inline-ico" />
              {streak} {streak === 1 ? 'day' : 'days'}
            </strong>
          </>
        }
      />
      {section === 'entries' && (
        <div className="cx-journal">
          <Composer />
          <Entries />
        </div>
      )}
      {section === 'reviews' && <Reviews />}
    </div>
  )
}
