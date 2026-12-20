// Both studies cover one unit square, centered on the origin, with +Y up.
// This field describes only elevation. It never depends on the tessellation.
const sq = x => x * x
const bell = x => Math.exp(-sq(x))
export function terrain(x, y) {
  const u = .8 * x + .6 * y, v = .8 * y - .6 * x
  const spine = .076 * Math.sin(10 * u) + .023 * Math.sin(21 * u + 1)
  const peaks = .41 + .54 * bell((u - .16) / .13) + .38 * bell((u + .25) / .13)
  const main = peaks * bell((v - spine) / (.061 + .019 * Math.cos(11 * u)))
  const flank = .44 * bell((v - .19 - .05 * Math.sin(9 * u)) / .074) * bell((u + .06) / .39)
  const foothill = .17 * bell((v + .036) / .26) * bell(u / .53)
  return Math.min(1, (main + flank + foothill) / 1.08)
}

// A density map stays fixed in field coordinates even if the user edits
// individual heights, erases a cell or tries a different height pattern.
export const terrains=Object.freeze({
  Ridge:terrain,
  Basin(x,y){
    const r=Math.hypot(x+.035,y-.02)
    return .08+.84*bell((r-.27)/.081)+.07*bell((r-.43)/.08)
  },
  Dunes(x,y){
    const u=.92*x+.39*y,v=.92*y-.39*x
    const wave=Math.cos(19*(u+.08*Math.sin(6*v)))
    return .06+.91*sq((1+wave)/2)*bell(v/.57)
  }
})

// For a linear slope and similar cell shapes, mean squared error scales
// as slope² times cell area. Spend more of the fixed budget on steep land
// while keeping a baseline density of one on plains.
const resolution = 80
let slopes
function sampleSlopes(source) {
  const step = .025
  return Float64Array.from({length: resolution ** 2}, (_, i) => {
    const x = (i % resolution + .5) / resolution - .5
    const y = (Math.floor(i / resolution) + .5) / resolution - .5
    const dx = (source(x + step, y) - source(x - step, y)) / (2 * step)
    const dy = (source(x, y + step) - source(x, y - step)) / (2 * step)
    return Math.sqrt(sq(dx) + sq(dy))
  })
}

function quantile(weights, rank) {
  let mass = weights.reduce((a, b) => a + b) * rank
  for (let k = 0; k < weights.length; k++) {
    if (mass < weights[k]) return (k + mass / weights[k]) / weights.length - .5
    mass -= weights[k]
  }
  return .5
}

function distribute(sites, blend, source) {
  // The analytic demo extends beyond the crop. Clamp finite maps where
  // centered differences sample past a border, and only cache the demo.
  const bound = v => Math.max(-.5, Math.min(.5, v))
  const field = source === terrain ? (slopes ??= sampleSlopes(terrain))
    : sampleSlopes((x, y) => source(bound(x), bound(y)))
  const rows = new Float64Array(resolution)
  const weights = field.map((slope, i) => {
    const density = 1 + blend * slope
    rows[Math.floor(i / resolution)] += density
    return density
  })
  for (const p of sites) {
    p[1] = quantile(rows, p[1] + .5)
    const row = Math.floor((p[1] + .5) * resolution)
    p[0] = quantile(weights.subarray(row * resolution, (row + 1) * resolution), p[0] + .5)
  }
}

function separate(sites) {
  const gap = .046, limit = .5 - gap / 2
  for (let pass = 0; pass < 12; pass++) {
    let moved = false
    for (let i = 0; i < sites.length; i++) {
      const p = sites[i]
      for (let j = 0; j < i; j++) {
        const q = sites[j], dx = p[0] - q[0], dy = p[1] - q[1]
        const d2 = sq(dx) + sq(dy)
        if (d2 >= gap * gap) continue
        const scale = (gap / Math.sqrt(d2) - 1) / 2
        p[0] += scale * dx
        p[1] += scale * dy
        q[0] -= scale * dx
        q[1] -= scale * dy
        moved = true
      }
    }
    for (const point of sites) for (let k = 0; k < 2; k++) {
      point[k] = Math.max(-limit, Math.min(limit, point[k]))
    }
    if (!moved) break
  }
}

export function makeSites(strength = 1, source = terrain, seed = 713) {
  const blend = Math.min(1, Math.max(0, strength))
  const jitter = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * .6
  const sites = Array.from({length: 100}, (_, i) => [
    (i % 10 + .5 + jitter()) / 10 - .5,
    (Math.floor(i / 10) + .5 + jitter()) / 10 - .5
  ])
  if (blend) distribute(sites, blend, source)
  // Lloyd relaxation at either setting gives each jittered site room.
  for (let pass = 0; pass < 3; pass++) {
    for (const [i, {points}] of cellsFor(sites).entries()) {
      let sum = 0, x = 0, y = 0
      points.forEach(([a, b], k) => {
        const [c, d] = points[(k + 1) % points.length]
        const w = a * d - b * c
        x += w * (a + c)
        y += w * (b + d)
        sum += w
      })
      sites[i] = [x / (3 * sum), y / (3 * sum)]
    }
    separate(sites)
  }
  if (blend) for (let pass = 0; pass < 14; pass++) refine(sites, blend, source)
  widenShortEdges(sites)
  return sites
}

// Coarse three-point mean on each triangle for placement only.
function estimate({site: [x, y], points}, source) {
  let sum = 0, area = 0
  points.forEach(([a, b], k) => {
    const [c, d] = points[(k + 1) % points.length]
    const size = (a - x) * (d - y) - (b - y) * (c - x)
    sum += size * (
      source((a * 4 + c + x) / 6, (b * 4 + d + y) / 6) +
      source((a + c * 4 + x) / 6, (b + d * 4 + y) / 6) +
      source((a + c + x * 4) / 6, (b + d + y * 4) / 6)
    )
    area += size
  })
  return sum / (3 * area)
}

// At each bisector, compare the two tiles' errors along the shared edge.
// A small change in site i displaces the boundary by its projection on
// (boundary point - site i) / distance between sites. Integrate that change
// to move the sites downhill in total squared error, with a bounded step.
function refine(sites, blend, source) {
  const grad = sites.map(() => [0, 0])
  const cells = cellsFor(sites)
  const means = cells.map(cell => estimate(cell, source))
  for (let i = 0; i < sites.length; i++) {
    const {site: [x, y], points, neighbors} = cells[i]
    for (let k = 0; k < points.length; k++) {
      const j = neighbors[k]
      if (j <= i) continue
      const [a, b] = points[k], [c, d] = points[(k + 1) % points.length]
      const [u, v] = sites[j]
      const s = Math.hypot(c - a, d - b) / Math.hypot(u - x, v - y) / 5
      for (let t = .1; t < 1; t += .2) {
        const px = a + t * (c - a), py = b + t * (d - b)
        const h = source(px, py)
        const g = s * (sq(h - means[i]) - sq(h - means[j]))
        grad[i][0] += g * (px - x)
        grad[i][1] += g * (py - y)
        grad[j][0] -= g * (px - u)
        grad[j][1] -= g * (py - v)
      }
    }
  }
  for (let i = 0; i < sites.length; i++) {
    const [gx, gy] = grad[i], step = blend * .009 / (.003 + Math.hypot(gx, gy))
    sites[i][0] -= gx * step
    sites[i][1] -= gy * step
  }
  separate(sites)
}

// Pull neighboring sites slightly closer when their shared edge nearly
// disappears. Reclip every pass so both sides always agree on the seam.
function widenShortEdges(sites) {
  const target = .016
  for (let pass = 0; pass < 6; pass++) {
    const cells = cellsFor(sites)
    for (let i = 0; i < sites.length; i++) {
      const {site: [x, y], points, neighbors} = cells[i]
      for (let k = 0; k < points.length; k++) {
        const j = neighbors[k]
        if (j !== -1 && j <= i) continue
        const [a, b] = points[k], [c, d] = points[(k + 1) % points.length]
        const length = Math.hypot(c - a, d - b)
        if (length >= target) continue
        if (j === -1) {
          const axis = Math.abs(a - c) < 1e-10 ? 0 : 1
          sites[i][axis] += Math.sign(axis ? b : a) * .35 * (target - length)
        } else {
          const [u, v] = sites[j]
          const f = (target - length) * .35 / Math.hypot(u - x, v - y)
          sites[i][0] += f * (u - x)
          sites[i][1] += f * (v - y)
          sites[j][0] -= f * (u - x)
          sites[j][1] -= f * (v - y)
        }
      }
    }
    separate(sites)
  }
}

// Clip by the perpendicular bisector of each pair. Carry the ID of the
// incoming edge at each vertex so even very short sides retain their mate.
export function cellsFor(sites) {
  return sites.map(([x, y], i) => {
    let polygon = [[-.5, -.5, -1], [.5, -.5, -1], [.5, .5, -1], [-.5, .5, -1]]
    for (let j = 0; j < sites.length; j++) {
      if (i === j) continue
      const dx = sites[j][0] - x, dy = sites[j][1] - y
      const d = dx * (x + dx / 2) + dy * (y + dy / 2)
      let a = polygon[polygon.length - 1], sa = dx * a[0] + dy * a[1] - d
      let out
      for (let k = 0; k < polygon.length; k++) {
        const b = polygon[k], sb = dx * b[0] + dy * b[1] - d
        if (sa > 0 || sb > 0) {
          out ??= polygon.slice(0, k)
          if ((sa > 0) !== (sb > 0)) {
            const t = sa / (sa - sb)
            out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), sa > 0 ? j : b[2]])
          }
        }
        if (out && sb <= 0) out.push(b)
        a = b
        sa = sb
      }
      if (out) polygon = out
    }
    const vertices = polygon.filter(([a, b], k) => {
      const prev = polygon[(k + polygon.length - 1) % polygon.length]
      return sq(a - prev[0]) + sq(b - prev[1]) > 1e-20
    })
    return {
      site: [x, y],
      points: vertices.map(([a, b]) => [a, b]),
      neighbors: vertices.map((_, k) => vertices[(k + 1) % vertices.length][2])
    }
  })
}

// Integrate on triangles that cover the exact polygon, independent of the
// grid used for density. Fit on centroids, then measure residuals at
// three different interior points per small triangle (degree-2 quadrature).
export function sampleRelief(cells, source = terrain) {
  const heights = [], errors = []
  let squared = 0, totalArea = 0
  for (const {site: [x, y], points} of cells) {
    let area = 0, sum = 0, residual = 0
    const triangles = points.map(([a, b], i) => {
      const [c, d] = points[(i + 1) % points.length]
      const size = ((a - x) * (d - y) - (b - y) * (c - x)) / 2
      const n = Math.max(1, Math.ceil(Math.sqrt(size * 18000)))
      area += size
      return {ux: (a - x) / n, uy: (b - y) / n, vx: (c - x) / n, vy: (d - y) / n, n, weight: size / (n * n)}
    })
    for (const measure of [false, true]) {
      const mean = Math.min(1, Math.max(0, sum / area))
      if (measure) heights.push(mean)
      for (const {ux, uy, vx, vy, n, weight} of triangles) {
        function sample(i, j, sign) {
          const a = x + i * ux + j * vx, b = y + i * uy + j * vy
          if (!measure) {
            sum += weight * source(a + sign * (ux + vx) / 3, b + sign * (uy + vy) / 3)
            return
          }
          const cx = a + sign * (ux + vx) / 6, cy = b + sign * (uy + vy) / 6
          residual += weight / 3 * (
            sq(source(cx, cy) - mean) +
            sq(source(cx + sign * ux / 2, cy + sign * uy / 2) - mean) +
            sq(source(cx + sign * vx / 2, cy + sign * vy / 2) - mean)
          )
        }
        for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
          sample(i, j, 1)
          if (i + j < n - 1) sample(i + 1, j + 1, -1)
        }
      }
    }
    errors.push(Math.sqrt(residual / area))
    squared += residual
    totalArea += area
  }
  return {heights, errors, rms: Math.sqrt(squared / totalArea)}
}
