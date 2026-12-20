import { clamp, easeInOutCubic, easeOutCubic, lerp, range, seeded, smoothstep } from './scrollMath'

/*
  The home page's opening drawing. Some two hundred marks (ticks, hairlines
  and nodes) lie scattered over the window; as `p` goes from 0 to 1 each one
  travels a curve of its own into its place on a set of concentric rings, and
  turns from the page's ink to the accent as it arrives.

  The rings are counted, not decorative: one node for every field note, one
  for every tool. Once they are home a single unbroken line is drawn through
  all the notes, and another through all the tools. The pale rings under the
  scatter are the desired state the marks have drifted from.

  Beats, in p:
    0.04–0.74  the marks travel, from the inner ring out, round the dial
    0.50–0.80  the rings close
    0.60–0.90  the lines through the notes and the tools are drawn
    0.84–0.98  one pulse leaves the centre; the drawing is still
*/
const beats = {
  travel: [0.04, 0.74],
  rings: [0.5, 0.8],
  threads: [0.6, 0.9],
  pulse: [0.84, 0.98],
} as const

// How much of the whole travel one mark's own journey takes.
const journey = 0.3
// The rings, as shares of the drawing's radius.
const ring = { tools: 0.235, notes: 0.76, dashes: 0.875, bezel: 1 }
// A turn the whole dial makes as it closes, in radians.
const turn = -0.7

type Kind = 'tool' | 'note' | 'dash' | 'tick'

interface Mark {
  kind: Kind
  // Where it lies at rest, as shares of the window.
  x: number
  y: number
  tilt: number
  // Its place on its ring.
  radius: number
  angle: number
  length: number
  // Its own window within the travel.
  start: number
  phase: number
}

export interface FieldReading {
  // The share of the way the marks still have to go: 1 scattered, 0 home.
  entropy: number
  notes: number
  tools: number
}

export interface FieldFrame {
  p: number
  // Seconds, for the slow drift of marks not yet home. Held, the drift stops.
  time: number
  // 0–1, for the drawing's first appearance.
  opacity: number
}

export interface FieldBox {
  width: number
  height: number
  // The rings' centre and radius.
  cx: number
  cy: number
  r: number
  // Where the page's own words are: marks crossing them are dimmed.
  quiet: Array<{ left: number; top: number; right: number; bottom: number }>
}

type Rgb = [number, number, number]

// The step that carries one line through all n points of a ring and back to
// its start: near 3/8 of the way round, and sharing no factor with n.
function starStep(n: number) {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)
  const wanted = Math.round(n * 0.375)
  for (let away = 0; away < n; away += 1) {
    for (const step of [wanted + away, wanted - away]) {
      if (step > 1 && step < n / 2 && gcd(n, step) === 1) return step
    }
  }
  return 1
}

function layMarks(notes: number, tools: number, compact: boolean) {
  const random = seeded(365)
  const bezel = compact ? 72 : 120
  const dashes = compact ? 24 : 36
  const rings: Array<[Kind, number, number]> = [
    ['tool', tools, ring.tools],
    ['note', notes, ring.notes],
    ['dash', dashes, ring.dashes],
    ['tick', bezel, ring.bezel],
  ]
  const marks: Mark[] = rings.flatMap(([kind, count, radius], order) =>
    Array.from({ length: count }, (_, index) => {
      const around = index / count
      return {
        kind,
        x: 0,
        y: 0,
        tilt: random() * Math.PI * 2,
        radius,
        angle: -Math.PI / 2 + around * Math.PI * 2,
        length: kind === 'dash'
          ? (2 * Math.PI * radius * 0.6) / count
          : index % (bezel / 12) === 0 ? 0.075 : 0.036,
        start: (1 - journey) * (0.5 * (order / (rings.length - 1)) + 0.38 * around + 0.12 * random()),
        phase: random() * Math.PI * 2,
      }
    }))
  // An even scatter with no grid to it: a low-discrepancy sequence, dealt to
  // the marks in shuffled order so no ring keeps a part of the window.
  const places = marks.map((_, index) => [
    (0.5 + index * 0.7548776662466927) % 1,
    (0.5 + index * 0.5698402909980532) % 1,
  ])
  for (const mark of marks) {
    const [[x, y]] = places.splice(Math.floor(random() * places.length), 1)
    mark.x = lerp(-0.03, 1.03, x) + (random() - 0.5) * 0.03
    mark.y = lerp(-0.03, 1.03, y) + (random() - 0.5) * 0.03
  }
  return marks
}

// How far along its own journey a mark is.
function arrival(mark: Mark, p: number) {
  const travelled = range(p, ...beats.travel)
  return easeInOutCubic(range(travelled, mark.start, mark.start + journey))
}

export function createConvergenceField(canvas: HTMLCanvasElement, count: { notes: number; tools: number }) {
  const context = canvas.getContext('2d')
  let box: FieldBox = { width: 0, height: 0, cx: 0, cy: 0, r: 0, quiet: [] }
  let marks: Mark[] = []
  let compact: boolean | undefined
  let ink: Rgb = [255, 255, 255]
  let accent: Rgb = [110, 231, 162]
  let strength = 1

  function resize(next: FieldBox, density: number) {
    box = next
    if (compact !== next.r < 220) {
      compact = next.r < 220
      marks = layMarks(count.notes, count.tools, compact)
    }
    const width = Math.round(next.width * density)
    const height = Math.round(next.height * density)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    context?.setTransform(density, 0, 0, density, 0, 0)
  }

  // The page's colours, read from its tokens each time the scheme changes.
  function recolour() {
    if (!context) return
    const style = getComputedStyle(canvas)
    const parse = (token: string): Rgb => {
      context.fillStyle = '#808080'
      context.fillStyle = style.getPropertyValue(token).trim()
      const hex = Number.parseInt(String(context.fillStyle).slice(1), 16)
      return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
    }
    ink = parse('--ink-1')
    accent = parse('--accent')
    // Dark lines on paper need more ink than light lines on the dark page.
    strength = ink[0] + ink[1] + ink[2] < 384 ? 1.35 : 1
  }

  const rgb = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`
  const between = (t: number) => rgb([
    Math.round(lerp(ink[0], accent[0], t)),
    Math.round(lerp(ink[1], accent[1], t)),
    Math.round(lerp(ink[2], accent[2], t)),
  ])

  // 1 clear of the words, falling to a fifth over them.
  function clearance(x: number, y: number) {
    let clear = 1
    for (const { left, top, right, bottom } of box.quiet) {
      const away = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
      clear = Math.min(clear, lerp(0.2, 1, smoothstep(clamp(away / 72))))
    }
    return clear
  }

  function draw({ p, time, opacity }: FieldFrame): FieldReading {
    const reading: FieldReading = { entropy: 0, notes: 0, tools: 0 }
    if (!context || !box.r) return reading
    const { width, height, cx, cy, r } = box
    const paint = (alpha: number) => {
      context.globalAlpha = clamp(alpha * opacity)
    }
    const circle = (radius: number, sweep = 1, from = -Math.PI / 2) => {
      context.beginPath()
      context.arc(cx, cy, Math.max(0, radius), from, from + Math.PI * 2 * sweep)
      context.stroke()
    }
    context.clearRect(0, 0, width, height)
    context.lineCap = 'round'
    const dial = turn * (1 - smoothstep(range(p, ...beats.travel)))

    // The desired state: always there, barely.
    context.strokeStyle = rgb(ink)
    context.lineWidth = 1
    paint(0.11 * strength)
    for (const radius of [ring.tools, ring.notes, ring.bezel]) circle(radius * r)
    context.setLineDash([2, 7])
    context.beginPath()
    context.moveTo(cx - r * 1.12, cy)
    context.lineTo(cx + r * 1.12, cy)
    context.moveTo(cx, cy - r * 1.12)
    context.lineTo(cx, cy + r * 1.12)
    context.stroke()
    context.setLineDash([])

    // The rings close in the accent.
    const closing = smoothstep(range(p, ...beats.rings))
    if (closing > 0) {
      context.strokeStyle = rgb(accent)
      paint(0.34 * strength * closing)
      circle(ring.notes * r, closing, -Math.PI / 2 + dial)
      circle(ring.tools * r, closing, -Math.PI / 2 + dial)
      paint(0.2 * strength * closing)
      circle(ring.bezel * r * 1.03, closing, -Math.PI / 2 + dial)
    }

    // One line through every note, one through every tool.
    const drawn = smoothstep(range(p, ...beats.threads))
    const thread = (n: number, radius: number, alpha: number) => {
      const step = starStep(n)
      const reach = drawn * n
      context.beginPath()
      for (let i = 0; i <= Math.ceil(reach); i += 1) {
        const at = (k: number) => {
          const angle = -Math.PI / 2 + (k * step * Math.PI * 2) / n
          return [cx + Math.cos(angle) * radius * r, cy + Math.sin(angle) * radius * r]
        }
        let [x, y] = at(i)
        if (i === 0) {
          context.moveTo(x, y)
          continue
        }
        if (i > reach) {
          const [px, py] = at(i - 1)
          x = lerp(px, x, reach - i + 1)
          y = lerp(py, y, reach - i + 1)
        }
        context.lineTo(x, y)
      }
      paint(alpha * strength)
      context.stroke()
    }
    if (drawn > 0) {
      context.strokeStyle = rgb(accent)
      context.lineWidth = compact ? 0.7 : 0.9
      thread(count.notes, ring.notes, 0.42)
      thread(count.tools, ring.tools, 0.7)
    }

    // The marks, each with the stretch of its curve just behind it.
    let left = 0
    for (const mark of marks) {
      const k = arrival(mark, p)
      left += 1 - k
      const home = k > 0.9995
      if (home && mark.kind === 'note') reading.notes += 1
      if (home && mark.kind === 'tool') reading.tools += 1

      const loose = 1 - k
      const angle = mark.angle + dial
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      const tx = cx + cos * mark.radius * r
      const ty = cy + sin * mark.radius * r
      const sx = mark.x * width + Math.sin(time * 0.32 + mark.phase) * 9
      const sy = mark.y * height + Math.cos(time * 0.27 + mark.phase * 1.7) * 9
      const swing = Math.min(Math.hypot(sx - tx, sy - ty) * 0.6, r * 1.1)
      // It comes onto its ring along the ring.
      const bx = tx + sin * swing
      const by = ty - cos * swing
      const ax = lerp(sx, cx, 0.22) + (sy - cy) * 0.16
      const ay = lerp(sy, cy, 0.22) - (sx - cx) * 0.16
      const along = (t: number) => {
        const u = 1 - t
        const [a, b, c, d] = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3]
        return [a * sx + b * ax + c * bx + d * tx, a * sy + b * ay + c * by + d * ty]
      }
      const [x, y] = along(k)
      const clear = home ? 1 : clearance(x, y)

      if (k > 0.002 && !home) {
        const reach = 0.3 * Math.sin(Math.PI * k) + 0.02
        const tail = Math.max(0, k - reach)
        const [fx, fy] = along(tail)
        context.beginPath()
        context.moveTo(fx, fy)
        for (let i = 1; i <= 10; i += 1) {
          const [qx, qy] = along(lerp(tail, k, i / 10))
          context.lineTo(qx, qy)
        }
        context.strokeStyle = rgb(accent)
        context.lineWidth = 1
        paint(0.6 * strength * Math.sin(Math.PI * k) * Math.min(clear, clearance(fx, fy)))
        context.stroke()
      }

      const colour = between(smoothstep(k))
      context.strokeStyle = colour
      context.fillStyle = colour
      const scale = compact ? 0.8 : 1
      if (mark.kind === 'tick' || mark.kind === 'dash') {
        const radial = mark.kind === 'tick'
        const rest = radial ? 5.5 * scale : 19 * scale
        const half = lerp(rest, (mark.length * r) / 2, k)
        const heading = lerp(mark.tilt + time * 0.05 * loose, angle + (radial ? 0 : Math.PI / 2) + Math.PI * 2, k)
        const [dx, dy] = [Math.cos(heading) * half, Math.sin(heading) * half]
        context.lineWidth = radial ? 1.2 : 0.9
        paint(lerp(radial ? 0.66 : 0.42, radial ? 0.85 : 0.6, k) * strength * clear)
        context.beginPath()
        context.moveTo(x - dx, y - dy)
        context.lineTo(x + dx, y + dy)
        context.stroke()
      } else if (mark.kind === 'note') {
        // A cross-hair that closes to a point.
        const arm = 5.5 * scale * loose
        if (arm > 0.4) {
          context.lineWidth = 1
          paint(0.8 * strength * clear * loose)
          context.beginPath()
          context.moveTo(x - arm, y)
          context.lineTo(x + arm, y)
          context.moveTo(x, y - arm)
          context.lineTo(x, y + arm)
          context.stroke()
        }
        paint(lerp(0.7, 1, k) * clear)
        context.beginPath()
        context.arc(x, y, lerp(1.1, 3.1, k) * scale, 0, Math.PI * 2)
        context.fill()
      } else {
        context.lineWidth = 1.1
        paint(lerp(0.6, 1, k) * clear)
        context.beginPath()
        context.arc(x, y, lerp(3.4, 2.5, k) * scale, 0, Math.PI * 2)
        if (k > 0.5) context.fill()
        context.stroke()
      }
    }

    // Everything is home: the centre lights, and one pulse leaves it.
    const pulse = range(p, ...beats.pulse)
    if (pulse > 0) {
      context.fillStyle = rgb(accent)
      paint(easeOutCubic(clamp(pulse * 3)))
      context.beginPath()
      context.arc(cx, cy, compact ? 2.6 : 3.6, 0, Math.PI * 2)
      context.fill()
      if (pulse < 1) {
        context.strokeStyle = rgb(accent)
        context.lineWidth = 1.4
        paint(0.7 * (1 - pulse))
        circle(easeOutCubic(pulse) * r * 1.12)
      }
    }
    context.globalAlpha = 1
    reading.entropy = marks.length ? left / marks.length : 0
    return reading
  }

  return { resize, recolour, draw }
}
