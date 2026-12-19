import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { IconPause, IconPlay } from './Icons'

const SPEEDS = [1, 1.25, 1.5, 2] as const

function formatTime(seconds: number | null) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--'
  const total = Math.floor(seconds)
  const minutes = Math.floor(total / 60)
  const remainder = total % 60
  return `${minutes}:${remainder.toString().padStart(2, '0')}`
}

function speedLabel(rate: number) {
  return `${rate}x`
}

interface FieldNoteAudioProps {
  src: string
  label?: string
}

export default function FieldNoteAudio({
  src,
  label = 'Listen to this field note',
}: FieldNoteAudioProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [duration, setDuration] = useState<number | null>(null)
  const [speedIndex, setSpeedIndex] = useState(0)
  const [buffering, setBuffering] = useState(false)
  const [failed, setFailed] = useState(false)

  const rate = SPEEDS[speedIndex]
  const durationReady = duration != null
  const progress = durationReady && duration > 0 ? Math.min(100, (current / duration) * 100) : 0

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    setPlaying(false)
    setCurrent(0)
    setDuration(null)
    setBuffering(false)
    setFailed(false)
    audio.playbackRate = SPEEDS[0]
    setSpeedIndex(0)

    const syncDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration)
      }
    }
    const onTime = () => setCurrent(audio.currentTime)
    const onPlay = () => setPlaying(true)
    const onPause = () => {
      setPlaying(false)
      setBuffering(false)
    }
    const onEnded = () => {
      setPlaying(false)
      setBuffering(false)
      setCurrent(audio.duration || 0)
    }
    const onWaiting = () => setBuffering(true)
    const onPlaying = () => setBuffering(false)
    const onCanPlay = () => setBuffering(false)
    const onError = () => {
      setFailed(true)
      setPlaying(false)
      setBuffering(false)
    }

    if (audio.readyState >= 1) syncDuration()
    if (audio.error) onError()

    audio.addEventListener('loadedmetadata', syncDuration)
    audio.addEventListener('durationchange', syncDuration)
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('waiting', onWaiting)
    audio.addEventListener('playing', onPlaying)
    audio.addEventListener('canplay', onCanPlay)
    audio.addEventListener('error', onError)

    return () => {
      audio.removeEventListener('loadedmetadata', syncDuration)
      audio.removeEventListener('durationchange', syncDuration)
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('waiting', onWaiting)
      audio.removeEventListener('playing', onPlaying)
      audio.removeEventListener('canplay', onCanPlay)
      audio.removeEventListener('error', onError)
    }
  }, [src])

  async function togglePlayback() {
    const audio = audioRef.current
    if (!audio || failed) return
    if (audio.paused) {
      try {
        await audio.play()
      } catch {
        // Autoplay or a transient play() rejection is not a load failure.
        // Ignore a stale rejection that arrives after a later play has started.
        if (audio.paused) {
          setPlaying(false)
          setBuffering(false)
        }
      }
    } else {
      audio.pause()
    }
  }

  function seekTo(value: number) {
    const audio = audioRef.current
    if (!audio || !durationReady || failed) return
    const next = Math.min(duration, Math.max(0, value))
    audio.currentTime = next
    setCurrent(next)
  }

  function cycleSpeed() {
    const audio = audioRef.current
    const nextIndex = (speedIndex + 1) % SPEEDS.length
    setSpeedIndex(nextIndex)
    if (audio) audio.playbackRate = SPEEDS[nextIndex]
  }

  const timeText = `${formatTime(durationReady ? current : null)} / ${formatTime(duration)}`
  const statusText = failed
    ? 'This field note audio could not be loaded.'
    : buffering
      ? 'Loading field note audio'
      : ''

  return (
    <div
      className="field-note-audio"
      role="group"
      aria-label={label}
      aria-busy={buffering || undefined}
    >
      <audio ref={audioRef} className="visually-hidden" preload="metadata" src={src} />
      <button
        className="field-note-audio__play"
        type="button"
        onClick={() => { void togglePlayback() }}
        aria-label={playing ? 'Pause field note audio' : 'Play field note audio'}
        disabled={failed}
      >
        {playing ? <IconPause /> : <IconPlay />}
      </button>
      <span className="field-note-audio__label">{label}</span>
      <input
        className="field-note-audio__seek"
        type="range"
        min={0}
        max={durationReady ? duration : 0}
        step={1}
        value={durationReady ? Math.min(current, duration) : 0}
        disabled={!durationReady || failed}
        aria-label="Seek field note audio"
        aria-valuemin={0}
        aria-valuemax={durationReady ? Math.round(duration) : 0}
        aria-valuenow={durationReady ? Math.round(current) : 0}
        aria-valuetext={timeText}
        style={{ '--field-note-progress': `${progress}%` } as CSSProperties}
        onChange={(event) => seekTo(Number(event.currentTarget.value))}
      />
      <span className="field-note-audio__time">{timeText}</span>
      <button
        className="field-note-audio__speed"
        type="button"
        onClick={cycleSpeed}
        aria-label={`Playback speed ${speedLabel(rate)}`}
        disabled={failed}
      >
        {speedLabel(rate)}
      </button>
      {failed && (
        <p className="field-note-audio__error" role="alert">
          This field note audio could not be loaded.
        </p>
      )}
      <span className="visually-hidden" aria-live="polite">{statusText}</span>
    </div>
  )
}
