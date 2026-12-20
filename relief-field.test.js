import assert from 'node:assert/strict'
import {cellsFor, makeSites, sampleRelief, terrain} from './relief-field.js'

const close = (a, b, tolerance = 1e-10) => assert.ok(Math.abs(a - b) <= tolerance, a + ' ≠ ' + b)
const distance = ([x, y], [a, b]) => Math.hypot(x - a, y - b)
const cross = ([a, b], [c, d], [e, f]) => (c - a) * (f - b) - (d - b) * (e - a)
const next = (points, i) => points[(i + 1) % points.length]

function checkCells(sites, cells) {
  assert.equal(cells.length, 100)
  let perimeter = 0
  const areas = cells.map(({site, points, neighbors}, i) => {
    assert.deepEqual(site, sites[i])
    assert.ok(site.every(v => Math.abs(v) <= .4775))
    assert.ok(sites.every((q, j) => i === j || distance(site, q) >= .045))
    assert.ok(points.length >= 3)
    assert.equal(points.length, neighbors.length)
    let area = 0
    for (const [k, p] of points.entries()) {
      const q = next(points, k)
      assert.ok(p.every(v => Math.abs(v) <= .5 + 1e-10))
      assert.ok(cross(p, q, next(points, k + 1)) > 0)
      assert.ok(cross(p, q, site) > 0)
      assert.ok(distance(p, q) >= .01)
      area += cross(p, q, site) / 2
      if (neighbors[k] === -1) {
        assert.ok(p.some((v, axis) => Math.abs(Math.abs(v) - .5) < 1e-10 && Math.abs(q[axis] - v) < 1e-10))
        perimeter += distance(p, q)
      } else {
        const mate = cells[neighbors[k]], back = mate.neighbors.indexOf(i)
        assert.ok(back >= 0)
        close(distance(q, mate.points[back]), 0)
        close(distance(p, next(mate.points, back)), 0)
        close(distance(site, p), distance(mate.site, p))
        close(distance(site, q), distance(mate.site, q))
      }
    }
    assert.ok(area > .003)
    return area
  })
  close(perimeter, 4)
  close(areas.reduce((sum, a) => sum + a), 1)
  return areas
}

// Independent reference using a raster and nearest-site lookup, with no
// polygon clipping, shared quadrature points, or triangle area weights.
function rasterError(sites, heights) {
  let squared = 0
  const n = 300
  for (let i = 0; i < n * n; i++) {
    const x = (i % n + .5) / n - .5, y = (Math.floor(i / n) + .5) / n - .5
    let best = Infinity, index = 0
    for (let j = 0; j < sites.length; j++) {
      const d = (x - sites[j][0]) ** 2 + (y - sites[j][1]) ** 2
      if (d < best) { best = d; index = j }
    }
    squared += (heights[index] - terrain(x, y)) ** 2
  }
  return Math.sqrt(squared / (n * n))
}

let even, previous = Infinity
for (let stop = 0; stop <= 10; stop++) {
  const sites = makeSites(stop / 10), cells = cellsFor(sites)
  const areas = checkCells(sites, cells)
  const {heights, errors, rms} = sampleRelief(cells)
  assert.equal(heights.length, 100)
  assert.equal(errors.length, 100)
  assert.ok([...heights, ...errors].every(v => v >= 0 && v <= 1))
  close(rms ** 2, areas.reduce((sum, a, i) => sum + a * errors[i] ** 2, 0))
  assert.ok(rms < previous)
  previous = rms
  if (stop === 0) {
    even = rms
    assert.ok(areas.every(a => a > .0075 && a < .0125))
  }
  if (stop === 10) {
    assert.ok(rms < .75 * even)
    assert.deepEqual(sites, makeSites())
  }
  if (stop % 5 === 0) close(rms, rasterError(sites, heights), .0002)
}

// Unequal-width rectangles have known mean and RMS on a linear ramp.
const ramp = sampleRelief(cellsFor([[-.375, 0], [-.125, 0]]), x => x + .5)
close(ramp.heights[0], .125)
close(ramp.heights[1], .625)
close(ramp.errors[0], .25 / Math.sqrt(12))
close(ramp.errors[1], .75 / Math.sqrt(12))
close(ramp.rms, Math.sqrt((.25 ** 3 + .75 ** 3) / 12))

// Four cocircular centers share a vertex. No zero-length diagonal edges.
const quarters = cellsFor([[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]])
assert.ok(quarters.every(c => c.points.length === 4 && c.neighbors.filter(n => n >= 0).length === 2))

const flat = (x, y) => {
  assert.ok(Math.abs(x) <= .5 && Math.abs(y) <= .5)
  return 1
}
const constant = sampleRelief(cellsFor(makeSites(1, flat)), flat)
constant.heights.forEach(h => close(h, 1))
close(constant.rms, 0)
console.log('100-cell Voronoi geometry, 11 density settings and area-weighted elevation errors passed', {even, adaptive: previous})
