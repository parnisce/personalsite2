import { useEffect, useRef, useState } from 'react'

// Small building blocks shared by the Habits, Journal and Money screens.

export function PageHead({ title, sub, children }) {
  return (
    <header className="cx-head">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {children && <div className="cx-head-actions">{children}</div>}
    </header>
  )
}

// A segmented control whose highlight slides between options.
export function Pills({ label, options, value, onChange }) {
  const root = useRef(null)
  const [thumb, setThumb] = useState(null)

  useEffect(() => {
    const el = root.current?.querySelector('[aria-pressed="true"]')
    if (el) setThumb({ left: el.offsetLeft, width: el.offsetWidth })
  }, [value, options])

  return (
    <div className="cx-pills" role="group" aria-label={label} ref={root}>
      {thumb && <i className="cx-pills-thumb" style={{ transform: `translateX(${thumb.left}px)`, width: thumb.width }} aria-hidden="true" />}
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

// Counts up to `value` when it changes.
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-US'), duration = 700 }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(value)
      from.current = value
      return undefined
    }
    const start = performance.now()
    const begin = from.current
    let frame
    const step = (t) => {
      const p = Math.min(1, (t - start) / duration)
      const eased = 1 - (1 - p) ** 4
      setShown(begin + (value - begin) * eased)
      if (p < 1) frame = requestAnimationFrame(step)
      else from.current = value
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])

  return <>{format(shown)}</>
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="cx-empty">
      {Icon && <Icon aria-hidden="true" />}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  )
}

export function Ico({ children }) {
  return <span className="cx-ico">{children}</span>
}
