import { Component } from 'react'
import { LIFE_KEY } from './life'

// Without this, one bad piece of saved data turns the whole admin into a blank page.
// It shows what went wrong and lets the person recover without opening the console.
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Admin crashed:', error, info?.componentStack)
  }

  resetLife = () => {
    if (!window.confirm('This clears the Habits, Journal and Money data saved in this browser. Your tasks and projects are not touched. Continue?')) return
    try {
      localStorage.removeItem(LIFE_KEY)
    } catch {
      // Nothing to clear.
    }
    window.location.reload()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const text = `${error?.message ?? error}`
    const where = `${error?.stack ?? ''}`.split('\n').slice(0, 6).join('\n')
    return (
      <div className="adm adm-login-page">
        <div className="adm-login" role="alert" style={{ maxWidth: 560 }}>
          <h1>Something went wrong</h1>
          <p className="adm-sub">This page hit an error, so it could not be drawn. Your tasks are safe.</p>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', fontSize: 12, padding: 12, borderRadius: 10, background: 'rgba(255,255,255,.05)', maxHeight: 220, overflow: 'auto' }}>
            {text}
            {where ? `\n\n${where}` : ''}
          </pre>
          <button type="button" className="adm-btn is-primary" onClick={() => window.location.reload()}>
            Reload
          </button>
          <button type="button" className="adm-btn is-ghost" onClick={this.resetLife}>
            Clear Habits, Journal and Money data
          </button>
        </div>
      </div>
    )
  }
}
