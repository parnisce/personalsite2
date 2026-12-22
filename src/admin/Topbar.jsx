import { useAdmin } from './ctx'
import { dayStreak } from './life'
import { longDate } from './store'

// Pages that are split into sections get a tab row under the breadcrumb.
export const SECTIONS = {
  insights: [
    { id: 'time', label: 'Time' },
    { id: 'habits', label: 'Habits' },
    { id: 'money', label: 'Money' },
  ],
  habits: [
    { id: 'board', label: 'Board' },
    { id: 'streaks', label: 'Streaks' },
  ],
  journal: [
    { id: 'entries', label: 'Entries' },
    { id: 'reviews', label: 'Weekly reviews' },
  ],
  money: [
    { id: 'overview', label: 'Overview' },
    { id: 'monthly', label: 'Monthly' },
    { id: 'recurring', label: 'Recurring' },
    { id: 'budget', label: 'Budget' },
    { id: 'goals', label: 'Goals' },
  ],
}

const TITLES = { today: 'Today', projects: 'Projects', project: 'Project', routines: 'Routines', insights: 'Insights', log: 'Log', enquiries: 'Enquiries', content: 'Site content', resources: 'Resources', resource: 'Resource', audit: 'Internal audit', analytics: 'Analytics', habits: 'Habits', journal: 'Journal', money: 'Money' }

export default function Topbar({ route }) {
  const { life, today } = useAdmin()
  const tabs = SECTIONS[route.name]
  const streak = dayStreak(life, today)
  const section = tabs?.find((t) => t.id === route.section)

  return (
    <div className="cx-top">
      <div className="cx-top-row">
        <nav className="cx-crumbs" aria-label="Breadcrumb">
          <span>Dashboard</span>
          <i aria-hidden="true">/</i>
          {section ? <a href={`#/${route.name}`}>{TITLES[route.name]}</a> : <b aria-current="page">{TITLES[route.name]}</b>}
          {section && (
            <>
              <i aria-hidden="true">/</i>
              <b aria-current="page">{section.label}</b>
            </>
          )}
        </nav>
        <span className="cx-top-spacer" />
        <a className="cx-pill" href="#/habits/streaks" title="Days in a row with a full habit day">
          <span className="cx-pill-ring" aria-hidden="true" />
          <span>
            Streak <b>{streak}</b>
          </span>
        </a>
        <span className="cx-pill is-date">{longDate(today)}</span>
      </div>
      {tabs && (
        <nav className="cx-tabs" aria-label="Sections">
          {tabs.map((t) => (
            <a key={t.id} href={`#/${route.name}/${t.id}`} className={route.section === t.id ? 'is-active' : ''} aria-current={route.section === t.id ? 'page' : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
      )}
    </div>
  )
}
