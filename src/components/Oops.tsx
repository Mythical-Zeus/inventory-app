import { Component, type ReactNode } from 'react'

/** When a screen fails to open (its code didn't load, or a bug), says so with a way out instead of a blank page. */
export class Oops extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    // A full reload each time: code that failed to load isn't tried again without one.
    return (
      <div className="screen">
        <div className="empty" role="alert">
          <p><strong>This screen didn’t open.</strong></p>
          <p className="muted small">Your parts and counts are safe on the phone.</p>
          <button className="btn primary" onClick={() => location.reload()}>Try again</button>
          <button className="btn" onClick={() => { location.hash = '#/'; location.reload() }}>Go to Home</button>
        </div>
      </div>
    )
  }
}
