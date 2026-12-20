import { useEffect, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { landing, planeSteps } from '../../content/landing'
import { tallCircuit, wideCircuit, type Circuit } from '../../lib/controlPlane'
import { topicBySlug } from '../../lib/siteTopics'
import { drive } from '../../lib/scrollEngine'
import { clamp, easeOutCubic, range, smoothstep } from '../../lib/scrollMath'

const { plane } = landing
const two = (value: number) => String(value).padStart(2, '0')

// A little scroll at each end, to arrive and to leave; the legs share the rest.
const drawing = [0.04, 0.92] as const

/*
  The circuit inks itself as the page scrolls: each leg in its own quarter,
  a rider on the live end of the line, and each station's ticks, one for
  every note or tool filed there, lighting as the line goes round it. Every
  step's words and links stand under the drawing the whole time; the scroll
  only lights the one it is on. The built page shows the circuit complete.
*/
export default function ControlPlane({ tools }: { tools: number }) {
  const stage = useRef<HTMLElement>(null)
  const steps = planeSteps.map((step) => {
    const topic = topicBySlug.get(step.topic)!
    const projects = 'projects' in step
    return { ...step, label: topic.label, count: topic.posts.length, projects, ticks: topic.posts.length + (projects ? tools : 0) }
  })
  const ticks = steps.map((step) => step.ticks)

  useEffect(() => {
    const section = stage.current!
    const all = (selector: string, root: Element = section) => [...root.querySelectorAll<SVGElement>(selector)]
    const circuits = all('svg').map((svg) => {
      const legs = all('[data-leg]', svg) as unknown as SVGPathElement[]
      return {
        legs,
        lengths: legs.map((leg) => leg.getTotalLength()),
        stations: all('[data-station]', svg),
        rider: svg.querySelector<SVGGElement>('[data-rider]')!,
      }
    })
    const items = [...section.querySelectorAll<HTMLElement>('[data-step]')]
    const leg = section.querySelector<HTMLElement>('[data-part="leg"]')!
    const share = section.querySelector<HTMLElement>('[data-part="share"]')!
    let current = -1
    let closed: boolean | undefined

    return drive(section, (p) => {
      const u = range(p, ...drawing) * items.length
      const active = clamp(Math.floor(u), 0, items.length - 1)
      const done = u >= items.length
      for (const { legs, lengths, stations, rider } of circuits) {
        legs.forEach((path, index) => {
          const k = smoothstep(clamp(u - index))
          path.style.strokeDashoffset = String(1 - k)
          // A round cap would mark the start of a leg not begun.
          path.style.visibility = k > 0 ? '' : 'hidden'
          if (index !== active) return
          const { x, y } = path.getPointAtLength(lengths[index] * k)
          rider.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`)
        })
        stations.forEach((station, index) => {
          station.style.setProperty('--lit', String(easeOutCubic(range(u - index, 0.3, 0.95))))
        })
      }
      items.forEach((item, index) => item.style.setProperty('--drawn', smoothstep(clamp(u - index)).toFixed(4)))
      share.textContent = `${String(Math.round((u / items.length) * 100)).padStart(3, '0')}%`
      if (active === current && done === closed) return
      current = active
      closed = done
      items.forEach((item, index) => {
        item.dataset.step = index === active ? 'live' : index < active ? 'done' : 'ahead'
      })
      leg.textContent = done ? plane.closed : `${plane.leg} ${two(active + 1)}/${two(items.length)}`
    })
  }, [])

  return (
    <section className="plane" ref={stage} aria-labelledby="plane-heading">
      <div className="plane__pin">
        <header className="plane__header">
          <h2 id="plane-heading">{plane.heading}</h2>
          <p className="plane__lede">{plane.lede}</p>
          <p className="plane__readout" aria-hidden="true">
            <span data-part="leg">{plane.closed}</span>
            <span data-part="share">100%</span>
          </p>
        </header>
        <div className="plane__figure" role="img" aria-label={plane.figure}>
          <Drawing className="plane__wide" circuit={wideCircuit} ticks={ticks} />
          <Drawing className="plane__tall" circuit={tallCircuit} ticks={ticks} />
        </div>
        <ol className="plane__steps">
          {steps.map((step, index) => (
            <li key={step.title} data-step="done">
              <h3><span aria-hidden="true">{two(index + 1)}</span>{step.title}</h3>
              <p className="plane__scope">{step.scope}</p>
              <p className="plane__detail">{step.detail}</p>
              <p className="plane__links">
                <StepLink to={step.to} label={step.label} count={step.count} unit="notes" />
                {step.projects && <StepLink to={plane.projects.to} label={plane.projects.label} count={tools} unit="tools" />}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function StepLink({ to, label, count, unit }: { to: string; label: string; count: number; unit: string }) {
  return (
    <Link to={to}>
      <span>{label}</span> <span className="plane__count">{count}<span className="visually-hidden"> {unit}</span></span>
    </Link>
  )
}

function Drawing({ className, circuit, ticks }: { className: string; circuit: Circuit; ticks: number[] }) {
  const { width, height, stations, legs } = circuit
  return (
    <svg className={className} viewBox={`0 0 ${width} ${height}`} fill="none" aria-hidden="true">
      <g className="plane__ghost">
        {stations.map(({ x, y, r }) => (
          <path key={x} d={`M${x - r * 1.22} ${y}H${x + r * 1.22}M${x} ${y - r * 1.22}V${y + r * 1.22}`} />
        ))}
        {legs.map((d) => <path key={d} d={d} />)}
      </g>
      {stations.map((station, index) => (
        <g key={station.x} data-station="" style={{ '--lit': 1 } as CSSProperties} transform={`translate(${station.x} ${station.y})`}>
          <Ticks r={station.r} count={ticks[index]} />
          <Emblem index={index} r={station.r * 0.4} />
        </g>
      ))}
      <g className="plane__line">
        {legs.map((d) => <path key={d} d={d} data-leg="" pathLength="1" strokeDasharray="1 1" />)}
      </g>
      <g className="plane__rider" data-rider="" transform={`translate(${stations[0].x} ${stations[0].y + stations[0].r})`}>
        <circle r="9" />
        <circle r="3.5" />
      </g>
    </svg>
  )
}

const fixed = (value: number) => Number(value.toFixed(2))

// One short stroke inside the station's ring for each note or tool there.
function Ticks({ r, count }: { r: number; count: number }) {
  const d = Array.from({ length: count }, (_, index) => {
    const angle = -Math.PI / 2 + (index / count) * Math.PI * 2
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
    return `M${fixed(cos * r * 0.72)} ${fixed(sin * r * 0.72)}L${fixed(cos * r * 0.86)} ${fixed(sin * r * 0.86)}`
  }).join('')
  return <path className="plane__ticks" d={d} />
}

// What each station does, in as few strokes as it takes: a wave read off a
// device, identities joined to one another, a gate inside a gate, a prompt.
function Emblem({ index, r }: { index: number; r: number }) {
  const n = (value: number) => fixed(value * r)
  // Three identities round a fourth, each joined to every other.
  const [a, b, c] = [0, 1, 2].map((i) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / 3
    return { x: Math.cos(angle), y: Math.sin(angle) }
  })
  const dot = (x: number, y: number) => `M${n(x - 0.13)} ${n(y)}a${n(0.13)} ${n(0.13)} 0 1 0 ${n(0.26)} 0a${n(0.13)} ${n(0.13)} 0 1 0 ${n(-0.26)} 0`
  const edge = (from: typeof a, to: typeof a) => {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    const [dx, dy] = [((to.x - from.x) / length) * 0.13, ((to.y - from.y) / length) * 0.13]
    return `M${n(from.x + dx)} ${n(from.y + dy)}L${n(to.x - dx)} ${n(to.y - dy)}`
  }
  const hub = { x: 0, y: 0 }
  const gate = (size: number) => `M0 ${n(-size)}L${n(size)} 0L0 ${n(size)}L${n(-size)} 0Z`
  const d = [
    `M${n(-1)} 0H${n(-0.6)}L${n(-0.3)} ${n(-0.75)}L${n(0.1)} ${n(0.75)}L${n(0.4)} ${n(-0.3)}L${n(0.55)} 0H${n(1)}`,
    [a, b, c, hub].map(({ x, y }) => dot(x, y)).join('') + edge(a, b) + edge(b, c) + edge(c, a) + edge(a, hub) + edge(b, hub) + edge(c, hub),
    gate(1) + gate(0.5),
    `M${n(-0.75)} ${n(-0.6)}L${n(-0.1)} 0L${n(-0.75)} ${n(0.6)}M${n(0.1)} ${n(0.6)}H${n(0.8)}`,
  ][index]
  return <path className="plane__emblem" d={d} />
}
