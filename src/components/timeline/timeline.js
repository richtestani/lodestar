// ============================================================
// timeline.js — shared logic for the timeline module's layouts:
// reading years out of dates, spacing the stops, and following the
// page scroll. Positions are in "stops": 0 is the first item, 1 the
// second, 1.5 halfway between the second and third.
// ============================================================
import { onBeforeUnmount, onMounted, ref } from 'vue'

// A prop that takes one of these values; the first is the default.
export const oneOf = (...values) => ({ type: String, default: values[0], validator: (v) => values.includes(v) })

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// The year an item sits at: `year` if given, else the first four-digit
// year in `date` ('Spring 2014', '1960s'). 'Today' / 'Now' / 'Present'
// is this year. null when there isn't one ('Phase 2').
export function yearOf(item) {
  if (item.year != null && Number.isFinite(Number(item.year))) return Number(item.year)
  const date = String(item.date ?? '').trim()
  if (/^(today|now|present)$/i.test(date)) return new Date().getFullYear()
  const m = date.match(/(?:^|\D)([12]\d{3})(?!\d)/)
  return m ? Number(m[1]) : null
}

// Every item's year, or null unless they all have one and run in order
// (either way). Without years, journeys show each item's `date` instead
// of the rolling counter.
export function yearsOf(items) {
  const years = items.map(yearOf)
  if (years.length < 2 || years.includes(null)) return null
  const steps = years.slice(1).map((y, i) => y - years[i])
  const ordered = steps.every((s) => s >= 0) || steps.every((s) => s <= 0)
  return ordered && steps.some((s) => s !== 0) ? years : null
}

// Value at a fractional position in a list of numbers.
export function valueAt(list, pos) {
  const p = clamp(pos, 0, list.length - 1)
  const i = Math.floor(p)
  return i >= list.length - 1 ? list[i] : list[i] + (list[i + 1] - list[i]) * (p - i)
}

// The reverse: the fractional position of a value in a rising list.
export function positionOf(list, value) {
  if (value <= list[0]) return 0
  for (let i = 1; i < list.length; i++) {
    if (value <= list[i]) return i - 1 + (value - list[i - 1]) / (list[i] - list[i - 1] || 1)
  }
  return list.length - 1
}

// Where each stop sits on the dial, in px. With years, gaps follow the
// time between them, within limits so stops never collide or drift
// out of sight.
export function dialStops(items, years, scale) {
  const xs = [0]
  const spans = years?.slice(1).map((y, i) => Math.abs(y - years[i]))
  const average = spans ? spans.reduce((a, b) => a + b, 0) / spans.length : 0
  for (let i = 1; i < items.length; i++) {
    const gap = spans && scale === 'time' ? clamp((spans[i - 1] / average) * 200, 130, 420) : 200
    xs.push(xs[i - 1] + gap)
  }
  return xs
}

// Small marks between stops: one per year where they fit.
export function dialTicks(xs, years) {
  const ticks = []
  for (let i = 1; i < xs.length; i++) {
    const gap = xs[i] - xs[i - 1]
    const span = years ? Math.abs(years[i] - years[i - 1]) : 0
    const parts = span >= 4 && gap / span >= 8 ? span : Math.round(gap / 20)
    for (let k = 1; k < parts; k++) ticks.push(xs[i - 1] + (gap * k) / parts)
  }
  return ticks
}

// Follows the page scroll. `pos` is the position at the middle of the
// screen, -1 until the first stop gets there; `fill` (0–1) is how far
// down `track` that is. `stops` returns the elements to measure.
export function useScrollPosition(track, stops) {
  const pos = ref(-1)
  const fill = ref(0)
  let frame = 0
  let sizes

  function measure() {
    frame = 0
    const els = stops()
    if (!track.value || !els.length) return
    const line = window.innerHeight / 2
    // A timeline at the very end of a page may never reach mid-screen.
    const doc = document.documentElement
    const atEnd = window.scrollY > 0 && window.scrollY + window.innerHeight >= doc.scrollHeight - 2
    const box = track.value.getBoundingClientRect()
    if (atEnd && box.bottom > 0) {
      pos.value = els.length - 1
      fill.value = 1
      return
    }
    const centers = els.map((el) => { const r = el.getBoundingClientRect(); return r.top + r.height / 2 })
    pos.value = line < centers[0] ? -1 : positionOf(centers, line)
    fill.value = clamp((line - box.top) / (box.height || 1), 0, 1)
  }
  const queue = () => { frame ||= requestAnimationFrame(measure) }

  function scrollToStop(i) {
    const r = stops()[i]?.getBoundingClientRect()
    if (!r) return
    window.scrollTo({
      top: window.scrollY + r.top + r.height / 2 - window.innerHeight / 2 + 1,
      behavior: reducedMotion() ? 'instant' : 'smooth',
    })
  }

  onMounted(() => {
    measure()
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    sizes = new ResizeObserver(queue) // images and fonts change heights
    sizes.observe(track.value)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', queue)
    window.removeEventListener('resize', queue)
    sizes?.disconnect()
    cancelAnimationFrame(frame)
  })
  return { pos, fill, scrollToStop }
}
