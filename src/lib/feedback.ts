import { getSettings } from './settings'

let ctx: AudioContext | undefined

/** A short beep and buzz when a scan finds a part or a count is saved (Settings → Beep and buzz). */
export function ping(kind: 'ok' | 'warn' = 'ok'): void {
  if (getSettings().feedback === false) return
  try { navigator.vibrate?.(kind === 'ok' ? 35 : [40, 60, 40]) } catch { /* not supported */ }
  try {
    ctx ??= new AudioContext()
    const o = ctx.createOscillator(), g = ctx.createGain()
    o.frequency.value = kind === 'ok' ? 1320 : 440
    g.gain.setValueAtTime(0.0001, ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.01)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (kind === 'ok' ? 0.09 : 0.22))
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.25)
  } catch { /* no audio */ }
}
