import { useEffect, useRef, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import { landing } from '../../content/landing'
import { subscribeColorScheme } from '../../lib/colorScheme'
import { createConvergenceField } from '../../lib/convergenceField'
import { onFrame, scrollToTarget } from '../../lib/scrollEngine'
import { clamp, easeInOutCubic, easeOutCubic, lerp, pinProgress, range, seeded, smoothstep } from '../../lib/scrollMath'
import { useFieldPlaying } from '../../lib/fieldControl'
import { IconArrowDown } from '../Icons'

const { hero } = landing
const letters = [...hero.resolved]
const title = [...hero.steady, hero.resolved].join(' ')

/*
  Beats over the stage, in scroll progress (the drawing's own are in
  convergenceField.ts):
    0.00–0.04  the field lies scattered
    0.10–0.66  the heading's last word gathers, letter by letter
    0.04–0.74  entropy falls as the marks come home
    0.90–1.00  everything holds, locked
*/
const gather = [0.1, 0.66] as const
const locked = 0.86

/*
  The page is built, and first painted, in its resolved state. Nothing holds
  it there, so it comes apart by itself: the timeline runs back from its end
  to wherever the scroll is. From then on only the scroll puts it right.
*/
const opening = { hold: 500, fall: 1900 }

function jump(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  // Adding #field-notes to the address would be a navigation to the router.
  event.preventDefault()
  scrollToTarget('#field-notes')
  document.getElementById('field-notes-heading')?.focus({ preventScroll: true })
}

export default function ConvergenceStage({ notes, tools }: { notes: number; tools: number }) {
  const stage = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const playing = useFieldPlaying()
  const drifting = useRef(playing)

  useEffect(() => {
    drifting.current = playing
  }, [playing])

  useEffect(() => {
    const section = stage.current!
    const surface = canvas.current!
    const find = (name: string) => section.querySelector<HTMLElement>(`[data-part="${name}"]`)!
    const [pin, aperture, copy, meter] = ['pin', 'aperture', 'copy', 'meter'].map(find)
    const [entropyText, notesText, toolsText, stateText] = ['entropy', 'notes', 'tools', 'state'].map(find)
    const glyphs = [...section.querySelectorAll<HTMLElement>('[data-glyph]')]
    const random = seeded(11)
    const scatter = glyphs.map((_, index) => ({
      // Fanned out to the right and kept clear of the lines above and below.
      x: 0.035 * index + (random() - 0.5) * 0.1,
      y: lerp(-0.05, 0.17, random()),
      turn: (random() - 0.5) * 56,
      start: (index / glyphs.length) * 0.5,
    }))
    const field = createConvergenceField(surface, { notes, tools })
    const still = window.matchMedia('(prefers-reduced-motion: reduce)')

    let stale = true
    const measure = () => {
      const frame = pin.getBoundingClientRect()
      const inside = (element: HTMLElement) => {
        const { left, top, right, bottom } = element.getBoundingClientRect()
        return { left: left - frame.left, top: top - frame.top, right: right - frame.left, bottom: bottom - frame.top }
      }
      const opens = inside(aperture)
      field.resize({
        width: frame.width,
        height: frame.height,
        cx: (opens.left + opens.right) / 2,
        cy: (opens.top + opens.bottom) / 2,
        r: Math.min(opens.right - opens.left, opens.bottom - opens.top) / 2,
        quiet: [inside(copy), inside(meter)],
      }, Math.min(window.devicePixelRatio || 1, 2))
      stale = true
    }
    const recolour = () => {
      field.recolour()
      stale = true
    }
    measure()
    recolour()
    const resized = new ResizeObserver(measure)
    for (const element of [pin, aperture, copy]) resized.observe(element)
    const unsubscribeScheme = subscribeColorScheme(recolour)

    let opened = 0
    let time = 0
    let before = 0
    let last = -1
    const stop = onFrame((now) => {
      const { p: scrolled, rect, height } = pinProgress(section)
      const elapsed = Math.min(64, now - (before || now))
      before = now
      if (rect.bottom < 0 || rect.top > height) return
      opened += elapsed
      const fallen = still.matches ? 1 : easeInOutCubic(clamp((opened - opening.hold) / opening.fall))
      const opacity = still.matches ? 1 : easeOutCubic(clamp(opened / 400))
      const p = lerp(1, scrolled, fallen)
      const drifts = drifting.current && !still.matches && p < 0.74
      if (drifts) time += elapsed / 1000
      if (!stale && !drifts && opacity === 1 && Math.abs(p - last) < 0.00005) return
      last = p
      stale = false

      const reading = field.draw({ p, time, opacity })
      glyphs.forEach((glyph, index) => {
        const { x, y, turn, start } = scatter[index]
        const k = easeOutCubic(range(range(p, ...gather), start, start + 0.5))
        const loose = 1 - k
        glyph.style.transform = loose ? `translate3d(${x * loose}em, ${y * loose}em, 0) rotate(${turn * loose}deg)` : ''
        glyph.style.opacity = String(lerp(0.58, 1, smoothstep(k)))
      })
      entropyText.textContent = reading.entropy.toFixed(2)
      notesText.textContent = String(reading.notes).padStart(2, '0')
      toolsText.textContent = String(reading.tools).padStart(2, '0')
      meter.style.setProperty('--entropy', reading.entropy.toFixed(4))
      const state = p >= locked ? 'locked' : p > 0.045 ? 'reconciling' : 'drifting'
      if (meter.dataset.state !== state) {
        meter.dataset.state = state
        stateText.textContent = hero.states[state]
      }
    })

    return () => {
      stop()
      resized.disconnect()
      unsubscribeScheme()
    }
  }, [notes, tools])

  return (
    <section className="converge" ref={stage} aria-labelledby="landing-title">
      <div className="converge__pin" data-part="pin">
        <canvas className="converge__field" ref={canvas} aria-hidden="true" />
        <div className="converge__frame">
          <div className="converge__copy" data-part="copy">
            {/* Named as one phrase: the last line is set letter by letter. */}
            <h1 id="landing-title" className="converge__title" aria-label={title}>
              <span aria-hidden="true">{hero.steady.join(' ')} </span>
              <span className="converge__word" aria-hidden="true">
                {letters.map((letter, index) => (
                  <span key={index} data-glyph>{letter}</span>
                ))}
              </span>
            </h1>
            <p className="converge__lede">{hero.lede}</p>
            <p className="converge__actions">
              <a className="landing-pill" href="#field-notes" onClick={jump}>
                {hero.jump}
                <IconArrowDown />
              </a>
              <Link className="landing-link" to={hero.start.to}>{hero.start.label}</Link>
            </p>
          </div>
          <div className="converge__aperture" data-part="aperture" aria-hidden="true" />
          {/* An instrument's dials, changing as the page scrolls: texture to
              look at, not something to have read out. */}
          <div className="converge__meter" data-part="meter" data-state="locked" aria-hidden="true">
            <dl>
              <div>
                <dt>{hero.readouts.entropy}</dt>
                <dd data-part="entropy">0.00</dd>
              </div>
              <div>
                <dt>{hero.readouts.notes}</dt>
                <dd><span data-part="notes">{notes}</span><small>/{notes}</small></dd>
              </div>
              <div>
                <dt>{hero.readouts.tools}</dt>
                <dd><span data-part="tools">{tools}</span><small>/{tools}</small></dd>
              </div>
            </dl>
            <p data-part="state">{hero.states.locked}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
