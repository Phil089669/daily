// A soft bell, synthesised so the app needs no sound file. Safari only plays audio after a tap has unlocked it,
// so starting a timer calls unlockAudio().

let context: AudioContext | null = null

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null
  context ??= new AudioContext()
  return context
}

export function unlockAudio(): void {
  void audio()?.resume()
}

/** Partials of a small singing bowl: frequency ratio, loudness, decay in seconds. */
const partials: [number, number, number][] = [
  [1, 1, 4.5],
  [2.76, 0.42, 2.8],
  [5.4, 0.2, 1.6],
  [8.93, 0.08, 0.9],
]

export function playGong(): void {
  const ctx = audio()
  if (ctx) {
    void ctx.resume()
    const start = ctx.currentTime + 0.02
    const master = ctx.createGain()
    master.gain.value = 0.3
    master.connect(ctx.destination)
    for (const [ratio, loudness, decay] of partials) {
      const oscillator = ctx.createOscillator()
      oscillator.type = 'sine'
      oscillator.frequency.value = 196 * ratio
      const envelope = ctx.createGain()
      envelope.gain.setValueAtTime(0.0001, start)
      envelope.gain.exponentialRampToValueAtTime(loudness, start + 0.015)
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay)
      oscillator.connect(envelope).connect(master)
      oscillator.start(start)
      oscillator.stop(start + decay + 0.1)
    }
  }
  navigator.vibrate?.([180, 120, 180])
}
