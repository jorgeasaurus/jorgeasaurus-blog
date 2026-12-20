/*
  The geometry of the home page's circuit: four stations, and one line that
  runs to each in turn, goes once round it and on, the way a belt runs over
  pulleys. It is worked out here from the stations' places and sizes, so the
  wide drawing and the tall one for phones are the same circuit.
*/
interface Station {
  x: number
  y: number
  r: number
}

interface Plan {
  width: number
  height: number
  stations: [Station, Station, Station, Station]
  // The line's way in to the top of the first station, and, from the left
  // side of the last, its way back round to the first.
  entry: string
  back: string
}

export interface Circuit {
  width: number
  height: number
  stations: Station[]
  legs: string[]
}

const full = Math.PI * 2
const fixed = (value: number) => Number(value.toFixed(2))

// A signal settling as it nears the first station, at `y`, ending at `to`.
function settling(from: number, to: number, y: number, swing: number) {
  const steps = 44
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const t = i / steps
    const calm = (1 - t) ** 1.5
    const wave = Math.sin(t * 41) * 0.62 + Math.sin(t * 67 + 1.3) * 0.38
    return `${fixed(from + (to - from) * t)} ${fixed(y + wave * swing * calm)}`
  })
  return `M${points.join('L')}`
}

// Stations turn the line one way and the other by turns: 1 is clockwise.
const spin = (index: number) => (index % 2 === 0 ? 1 : -1)

// The angles at which a straight run leaves one station and meets the next.
function run(a: Station, b: Station, sa: number, sb: number) {
  const [dx, dy] = [b.x - a.x, b.y - a.y]
  const distance = Math.hypot(dx, dy)
  const cos = (a.r * sa - b.r * sb) / distance
  for (const sin of [Math.sqrt(1 - cos * cos), -Math.sqrt(1 - cos * cos)]) {
    const mx = (cos * dx - sin * dy) / distance
    const my = (cos * dy + sin * dx) / distance
    if (-my * dx + mx * dy <= 0) continue
    return { leave: Math.atan2(my * sa, mx * sa), meet: Math.atan2(my * sb, mx * sb) }
  }
  return { leave: 0, meet: 0 }
}

// Once round the station, then on to the angle the line leaves at.
function lap({ x, y, r }: Station, from: number, to: number, turn: number) {
  const sweep = ((((to - from) * turn) % full) + full) % full + full
  const pieces = Math.ceil(sweep / (full / 3))
  return Array.from({ length: pieces }, (_, i) => {
    const angle = from + turn * sweep * ((i + 1) / pieces)
    return `A${r} ${r} 0 0 ${turn > 0 ? 1 : 0} ${fixed(x + r * Math.cos(angle))} ${fixed(y + r * Math.sin(angle))}`
  }).join('')
}

const at = ({ x, y, r }: Station, angle: number) => `${fixed(x + r * Math.cos(angle))} ${fixed(y + r * Math.sin(angle))}`

function circuit({ width, height, stations, entry, back }: Plan): Circuit {
  const runs = stations.slice(1).map((next, i) => run(stations[i], next, spin(i), spin(i + 1)))
  const legs = stations.map((station, i) => {
    const meet = i === 0 ? -Math.PI / 2 : runs[i - 1].meet
    const leave = runs[i]?.leave ?? Math.PI
    const wayIn = i === 0 ? entry : `M${at(stations[i - 1], runs[i - 1].leave)}L${at(station, meet)}`
    return wayIn + lap(station, meet, leave, spin(i)) + (i === stations.length - 1 ? back : '')
  })
  return { width, height, stations, legs }
}

export const wideCircuit = circuit({
  width: 1120,
  height: 404,
  stations: [
    { x: 176, y: 300, r: 84 },
    { x: 426, y: 150, r: 118 },
    { x: 694, y: 272, r: 92 },
    { x: 986, y: 138, r: 108 },
  ],
  entry: settling(2, 176, 216, 44),
  back: 'V364A20 20 0 0 1 858 384H176',
})

export const tallCircuit = circuit({
  width: 360,
  height: 330,
  stations: [
    { x: 92, y: 88, r: 42 },
    { x: 262, y: 78, r: 60 },
    { x: 128, y: 218, r: 50 },
    { x: 290, y: 232, r: 54 },
  ],
  entry: settling(1, 92, 46, 22),
  back: 'V304A14 14 0 0 1 222 318H64A14 14 0 0 1 50 304V88',
})
