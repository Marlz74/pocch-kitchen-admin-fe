/**
 * Loud repeating alert for the kitchen screen, made with Web Audio so there
 * is no sound file to ship.
 *
 * Browsers only allow sound after a click or tap, unless Chrome is started
 * with --autoplay-policy=no-user-gesture-required (the kitchen PC shortcut).
 * unlockKitchenAlert() is safe to call any time; it resolves to whether
 * sound is now allowed.
 */

let context: AudioContext | null = null

export async function unlockKitchenAlert(): Promise<boolean> {
  try {
    context ??= new AudioContext()
    if (context.state !== 'running') {
      // Without a click, resume() can stay pending, so don't wait forever.
      await Promise.race([
        context.resume(),
        new Promise((resolve) => window.setTimeout(resolve, 300)),
      ])
    }
  } catch {
    return false
  }
  return canPlayKitchenAlert()
}

export function canPlayKitchenAlert(): boolean {
  return context !== null && context.state === 'running'
}

const BURST_EVERY_S = 4
const ALERT_LENGTH_S = 30

/** Everything the current alert plays goes through this, so Seen can cut it. */
let alertGain: GainNode | null = null

/** Schedule one burst (three rising beeps, about 0.7 s) at `at` on the audio clock. */
function scheduleBurst(ctx: AudioContext, output: AudioNode, at: number): void {
  const notes = [880, 1046, 1318]
  notes.forEach((frequency, index) => {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = frequency
    const start = at + index * 0.22
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.5, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.2)
    osc.connect(gain).connect(output)
    osc.start(start)
    osc.stop(start + 0.21)
  })
}

/**
 * Start the repeating alert: a burst every 4 seconds for 30 seconds.
 *
 * All bursts are scheduled up front on the audio clock, which keeps running
 * when the window is hidden or minimised. Browser timers don't (Chrome slows
 * them to once a minute), so no setInterval is used. Calling it again while
 * an alert plays restarts the 30 seconds.
 */
export function startKitchenAlert(): void {
  if (!context || context.state !== 'running') return
  stopKitchenAlert()

  const ctx = context
  const master = ctx.createGain()
  master.gain.value = 1
  master.connect(ctx.destination)
  alertGain = master

  const now = ctx.currentTime + 0.02
  for (let offset = 0; offset < ALERT_LENGTH_S; offset += BURST_EVERY_S) {
    scheduleBurst(ctx, master, now + offset)
  }
}

/** Silence the alert at once (Seen button, leaving the page). */
export function stopKitchenAlert(): void {
  if (!alertGain || !context) {
    alertGain = null
    return
  }
  const gain = alertGain
  alertGain = null
  const now = context.currentTime
  gain.gain.cancelScheduledValues(now)
  gain.gain.setValueAtTime(0.0001, now)
  gain.disconnect()
}

/** One burst, for a quick test. */
export function playKitchenChime(): void {
  if (!context || context.state !== 'running') return
  scheduleBurst(context, context.destination, context.currentTime + 0.02)
}
