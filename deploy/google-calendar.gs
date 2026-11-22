/**
 * google-calendar.gs — Lodestar form → Google Calendar.
 *
 * Receives a form page's `calendar` event and creates it on your Google
 * Calendar. If the visitor ticked "Send me a calendar invite" (the form's
 * `calendar.includeIcs`), they're added as a guest and Google emails them a
 * real invitation — Accept / Decline, and it updates if you move the event.
 *
 * SETUP (about 10 minutes, once per site)
 *  1. Signed in as the Google account whose calendar should get the events,
 *     go to https://script.google.com → New project. Name it, e.g.
 *     "Website bookings".
 *  2. Replace the contents of Code.gs with this file. Adjust CONFIG below.
 *  3. Project Settings (gear) → set the Time zone to where events happen
 *     (e.g. America/New_York). Times from the form are read in this zone
 *     unless the form's calendar config sets `timezone`.
 *  4. Deploy → New deployment → type "Web app".
 *       Execute as:     Me
 *       Who has access: Anyone
 *     Authorize when asked (Google warns because it's your own unverified
 *     script — Advanced → Go to project).
 *  5. Copy the Web app URL (ends in /exec) into the form config:
 *       calendar: { …, endpoint: 'https://script.google.com/macros/s/…/exec' }
 *
 * After editing this file, use Deploy → Manage deployments → Edit → Version:
 * New version, so the same /exec URL serves the new code.
 *
 * The URL is public (it sits in your site's JavaScript), so this script
 * validates everything, caps submissions per hour, and only sends invites
 * when CONFIG.allowInvites is on. Invites go out from your Google account.
 */

const CONFIG = {
  calendarId: 'primary',      // or a specific calendar's ID (Calendar settings → Integrate calendar)
  allowInvites: true,         // false → never add the visitor as a guest
  maxPerHour: 20,             // submissions accepted per hour, across all visitors
  maxDaysAhead: 365,          // reject dates further out than this
  titlePrefix: '',            // e.g. '[Request] ' to mark unconfirmed events
  tentativeColor: CalendarApp.EventColor.GRAY, // color for status TENTATIVE; null to skip
}

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}')
    if (data._gotcha) return reply({ ok: true }) // honeypot — pretend it worked

    if (!underRateLimit()) return reply({ ok: false, error: 'rate_limited' })

    const ev = data.event || {}
    const tz = isZone(ev.timezone) ? ev.timezone : Session.getScriptTimeZone()
    const start = parseWhen(ev.start, ev.allDay, tz)
    const end = parseWhen(ev.end, ev.allDay, tz)
    if (!start || !end || end <= start) return reply({ ok: false, error: 'bad_dates' })

    const now = new Date()
    const latest = new Date(now.getTime() + CONFIG.maxDaysAhead * 864e5)
    if (end < now || start > latest) return reply({ ok: false, error: 'out_of_range' })
    if (end - start > 7 * 864e5) return reply({ ok: false, error: 'too_long' })

    const title = CONFIG.titlePrefix + (clip(ev.title, 200) || 'Website request')
    const options = { description: clip(ev.description, 4000), location: clip(ev.location, 300) }

    const guest = clip(data.guest, 254).trim()
    if (CONFIG.allowInvites && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(guest)) {
      options.guests = guest
      options.sendInvites = true
    }

    const cal = CalendarApp.getCalendarById(CONFIG.calendarId) || CalendarApp.getDefaultCalendar()
    const event = ev.allDay
      ? cal.createAllDayEvent(title, start, end, options) // end date is exclusive
      : cal.createEvent(title, start, end, options)

    if (String(ev.status).toUpperCase() !== 'CONFIRMED' && CONFIG.tentativeColor) {
      event.setColor(CONFIG.tentativeColor)
    }
    return reply({ ok: true, id: event.getId(), invited: !!options.guests })
  } catch (err) {
    console.error(err)
    return reply({ ok: false, error: 'server_error' })
  }
}

// A GET in the browser confirms the deployment is live.
function doGet() {
  return reply({ ok: true, service: 'lodestar-google-calendar' })
}

function parseWhen(s, allDay, tz) {
  s = String(s || '')
  const re = allDay ? /^\d{4}-\d{2}-\d{2}$/ : /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
  if (!re.test(s)) return null
  return Utilities.parseDate(s, tz, allDay ? 'yyyy-MM-dd' : "yyyy-MM-dd'T'HH:mm")
}

function isZone(tz) {
  if (!tz || typeof tz !== 'string' || !/^[A-Za-z_]+(\/[A-Za-z0-9_+\-]+)*$/.test(tz)) return false
  try { Utilities.formatDate(new Date(), tz, 'Z'); return true } catch (e) { return false }
}

function underRateLimit() {
  const lock = LockService.getScriptLock()
  lock.waitLock(5000)
  try {
    const cache = CacheService.getScriptCache()
    const key = 'n' + Math.floor(Date.now() / 36e5)
    const n = Number(cache.get(key) || 0)
    if (n >= CONFIG.maxPerHour) return false
    cache.put(key, String(n + 1), 3700)
    return true
  } finally {
    lock.releaseLock()
  }
}

function clip(s, n) {
  return String(s == null ? '' : s).slice(0, n)
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}
