// calendarEvent.js — turns a submitted form into a calendar event: a Google
// Calendar "add event" link and an .ics file (the universal format Apple
// Calendar, Outlook and Google all import). Used by ContactForm when its
// `calendar` prop is set; no backend needed.
//
//   calendar: {
//     title:       'Booking: {name} at {venue}', // {field} pulls in a field's value
//     date:        'date',      // field holding the date (YYYY-MM-DD) — required
//     start:       'time',      // field holding the start time; omit → all-day event
//     end:         'endTime',   // field holding the end time, or…
//     duration:    180,         // …minutes after start (default 60)
//     location:    '{venue}',
//     description: '{message}',
//     timezone:    'America/New_York', // optional — Google link only (see below)
//     status:      'TENTATIVE', // .ics STATUS: TENTATIVE (default) · CONFIRMED
//
//     endpoint:    'https://script.google.com/macros/s/…/exec', // optional — see below
//     includeIcs:  true,        // show the visitor a "Send me a calendar invite" checkbox
//     includeIcsLabel: 'Send me a calendar invite',
//   }
//
// endpoint — the URL of deploy/google-calendar.gs deployed as an Apps Script
// web app. Each submission then creates the event on your Google Calendar
// (Formspree still sends the email). With includeIcs, a visitor who ticks the
// box is added as a guest, so Google emails them a real invite (Accept /
// Decline, and it updates if you reschedule). With includeIcs but no
// endpoint, ticking the box shows them Google + .ics buttons after submit.
//
// Times are "floating" wall-clock times: 8:00 PM means 8:00 PM local to
// whoever opens the event, which suits in-person, single-location events.
// `timezone` pins the Google link to one zone for sites whose visitors
// might be elsewhere.

const pad = n => String(n).padStart(2, '0')

// '{name} at {venue}' → 'Sam at The Pour House'. Missing values drop out.
export const fillTemplate = (tpl, data) =>
  String(tpl ?? '')
    .replace(/\{(\w+)\}/g, (_, k) => (data[k] ?? '').toString())
    .replace(/[ \t]{2,}/g, ' ')
    .trim()

const parseTime = t => {
  const m = /^(\d{1,2}):(\d{2})/.exec(t || '')
  return m ? [Number(m[1]), Number(m[2])] : null
}

// Returns { title, location, description, start, end, allDay, timezone, status }
// or null when the date field is empty/invalid (the form still sends normally).
export function buildEvent(cfg = {}, data = {}) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data[cfg.date || 'date'] || '')
  if (!dm) return null
  const [y, mo, d] = [Number(dm[1]), Number(dm[2]) - 1, Number(dm[3])]

  const ev = {
    title:       fillTemplate(cfg.title, data) || 'Event',
    location:    fillTemplate(cfg.location, data),
    description: fillTemplate(cfg.description, data),
    timezone:    cfg.timezone || '',
    status:      (cfg.status || 'TENTATIVE').toUpperCase(),
  }

  const st = cfg.start ? parseTime(data[cfg.start]) : null
  if (!st) {
    // All-day: the end date is exclusive in both Google and iCalendar.
    return { ...ev, allDay: true, start: new Date(y, mo, d), end: new Date(y, mo, d + 1) }
  }

  // Dates here are wall-clock containers only — always formatted from their
  // local parts, so the browser's own zone never leaks into the output.
  const start = new Date(y, mo, d, st[0], st[1])
  const et = cfg.end ? parseTime(data[cfg.end]) : null
  let end
  if (et) {
    end = new Date(y, mo, d, et[0], et[1])
    if (end <= start) end.setDate(end.getDate() + 1) // 9 PM – 1 AM runs past midnight
  } else {
    end = new Date(y, mo, d, st[0], st[1] + (Number(cfg.duration) || 60))
  }
  return { ...ev, allDay: false, start, end }
}

const fmtDate = dt => `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}`
const fmtLocal = dt => `${fmtDate(dt)}T${pad(dt.getHours())}${pad(dt.getMinutes())}00`
const fmt = (dt, allDay) => (allDay ? fmtDate(dt) : fmtLocal(dt))

// The event as plain strings for the Apps Script endpoint — wall-clock
// 'YYYY-MM-DDTHH:mm' (or 'YYYY-MM-DD' for all-day), read in `timezone` or
// the script's own time zone.
export function serializeEvent(ev) {
  const d = dt => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`
  const t = dt => (ev.allDay ? d(dt) : `${d(dt)}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`)
  const { title, location, description, timezone, status, allDay } = ev
  return { title, location, description, timezone, status, allDay, start: t(ev.start), end: t(ev.end) }
}

// Fire-and-forget POST to the Apps Script web app. text/plain + no-cors
// skips the CORS preflight Apps Script can't answer; the response is opaque,
// so a calendar hiccup never blocks the form's own success.
export async function sendToCalendar(endpoint, body) {
  try {
    await fetch(endpoint, {
      method: 'POST', mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    })
    return true
  } catch {
    return false
  }
}

export function googleCalendarUrl(ev) {
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${fmt(ev.start, ev.allDay)}/${fmt(ev.end, ev.allDay)}`,
  })
  if (ev.description) q.set('details', ev.description)
  if (ev.location) q.set('location', ev.location)
  if (ev.timezone && !ev.allDay) q.set('ctz', ev.timezone)
  return `https://calendar.google.com/calendar/render?${q}`
}

// iCalendar text escaping + 75-octet line folding (RFC 5545 §3.1, §3.3.11).
const esc = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const enc = new TextEncoder()
function fold(line) {
  const out = []
  let cur = '', bytes = 0
  for (const ch of line) {
    const b = enc.encode(ch).length
    if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; bytes = 0 }
    cur += ch; bytes += b
  }
  out.push(cur)
  return out.join('\r\n ')
}

export function toIcs(ev, { uidHost = 'lodestar.site' } = {}) {
  const now = new Date()
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`
  const uid = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10)}@${uidHost}`
  const dt = (key, d) => (ev.allDay ? `${key};VALUE=DATE:${fmtDate(d)}` : `${key}:${fmtLocal(d)}`)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Lodestar//Contact Form//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    dt('DTSTART', ev.start),
    dt('DTEND', ev.end),
    `SUMMARY:${esc(ev.title)}`,
    ev.location && `LOCATION:${esc(ev.location)}`,
    ev.description && `DESCRIPTION:${esc(ev.description)}`,
    `STATUS:${ev.status}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean)
  return lines.map(fold).join('\r\n') + '\r\n'
}

export function downloadIcs(ev, filename = 'event.ics') {
  const host = typeof location !== 'undefined' ? location.hostname : undefined
  const blob = new Blob([toIcs(ev, { uidHost: host || undefined })], { type: 'text/calendar;charset=utf-8' })
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
