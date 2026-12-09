// Suoni del Focus (Focus.dc.html): note generate con Web Audio, nessun file.

export type FocusSound = "call" | "appt" | "goal" | "bell"

type Note = [freq: number, at: number, length: number, volume?: number, type?: OscillatorType]

const SEQ: Record<FocusSound, Note[]> = {
  call: [
    [784, 0, 0.14],
    [1175, 0.07, 0.22],
  ],
  appt: [
    [523, 0, 0.18],
    [659, 0.09, 0.18],
    [784, 0.18, 0.2],
    [1047, 0.27, 0.45],
  ],
  goal: [
    [523, 0, 0.16, 0.16, "triangle"],
    [659, 0.09, 0.16, 0.16, "triangle"],
    [784, 0.18, 0.16, 0.16, "triangle"],
    [1047, 0.27, 0.2, 0.18, "triangle"],
    [784, 0.42, 0.14, 0.12, "triangle"],
    [1047, 0.52, 1.6, 0.16, "triangle"],
    [1319, 0.52, 1.6, 0.12, "triangle"],
    [1568, 0.52, 1.6, 0.1, "triangle"],
    [523, 0.52, 1.6, 0.12],
    [2093, 0.62, 0.25, 0.05],
    [2637, 0.72, 0.25, 0.05],
    [3136, 0.82, 0.4, 0.05],
  ],
  bell: [
    [880, 0, 1.2, 0.16],
    [1760, 0, 0.6, 0.05],
    [880, 0.5, 1.4, 0.14],
    [1760, 0.5, 0.7, 0.04],
  ],
}

let context: AudioContext | null = null

export function playSound(kind: FocusSound) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    context ??= new AC()
    const ac = context
    if (ac.state === "suspended") void ac.resume()
    for (const [freq, at, length, volume = 0.18, type = "sine"] of SEQ[kind]) {
      const osc = ac.createOscillator()
      const gain = ac.createGain()
      osc.type = type
      osc.frequency.value = freq
      const t0 = ac.currentTime + at
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.012)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + length)
      osc.connect(gain)
      gain.connect(ac.destination)
      osc.start(t0)
      osc.stop(t0 + length + 0.05)
    }
  } catch {
    // Audio non disponibile: si va avanti in silenzio
  }
}
