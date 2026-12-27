import { useEffect, useRef, useState } from 'react'

// Non-tonal air noise, filtered as the viewer moves between chapters.
function enable() {
  const audio = new AudioContext()
  const length = audio.sampleRate * 3
  const buffer = audio.createBuffer(2, length, audio.sampleRate)
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1
  }
  const wind = audio.createBufferSource()
  wind.buffer = buffer
  wind.loop = true
  const air = audio.createBiquadFilter()
  air.type = 'lowpass'
  air.frequency.value = 360
  air.Q.value = -4
  const gain = audio.createGain()
  gain.gain.value = 0
  wind.connect(air).connect(gain).connect(audio.destination)
  wind.start()
  void audio.resume()
  return {
    audio,
    travel: (i: number) => {
      const now = audio.currentTime
      gain.gain.cancelScheduledValues(now)
      gain.gain.setTargetAtTime(0.29, now, 0.16)
      gain.gain.setTargetAtTime(0.085, now + 0.34, 0.52)
      air.frequency.setTargetAtTime(940 + i * 110, now, 0.14)
      air.frequency.setTargetAtTime(310 + i * 55, now + 0.28, 0.45)
    },
  }
}
export function Sound({ active }: { active: number }) {
  const sound = useRef<ReturnType<typeof enable> | null>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    sound.current?.travel(active)
  }, [active, on])
  useEffect(() => {
    function visibility() {
      const a = sound.current?.audio
      if (document.hidden) void a?.suspend()
      else void a?.resume()
    }
    document.addEventListener('visibilitychange', visibility)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      void sound.current?.audio.close()
    }
  }, [])
  if (typeof AudioContext === 'undefined') return null
  return (
    <button
      className="orbit-sound"
      aria-label={on ? 'Mute sound' : 'Enable sound'}
      aria-pressed={on}
      onClick={() => {
        if (sound.current) {
          void sound.current.audio.close()
          sound.current = null
        } else sound.current = enable()
        setOn(!on)
      }}
    >
      <i />
      <i />
      <i />
      <i />
    </button>
  )
}
