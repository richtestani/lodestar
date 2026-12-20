// ============================================================
// toolbox/security.mjs — who may talk to the dev toolbox.
//
// Every /__tools request:
//   1. must come from this computer (loopback socket address)
//   2. must name a loopback host (localhost, 127.x, [::1], *.localhost),
//      which blocks DNS-rebinding pages that point evil.example at 127.0.0.1
//   3. API calls: if the browser says where the call came from
//      (Origin / Sec-Fetch-Site), it has to be this same dev server
//
// Calls that save or run something (POST) also need all of:
//   • Origin equal to this dev server's origin (required, not optional)
//   • Referer on a /__tools page (Origin can't carry a path, so this is
//     what ties the call to the toolbox page itself)
//   • the X-Lodestar-Tools header and a JSON body, which a cross-site
//     form or "simple" fetch can't send without a CORS preflight, and
//     the toolbox answers every preflight with 403
// ============================================================

const LOOPBACK_HOST = /^(localhost|[a-z0-9-]+\.localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d{1,5})?$/i

export function isLoopbackAddress(addr = '') {
  if (addr.startsWith('::ffff:')) addr = addr.slice(7)
  return addr === '::1' || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(addr)
}

export const isLoopbackHost = (host = '') => LOOPBACK_HOST.test(host)

const selfOrigin = (req) => `${req.socket?.encrypted ? 'https' : 'http'}://${req.headers.host}`

// Returns null when the request may go ahead, else { status, error }.
export function checkRequest(req, { route, api = false, mutating = false }) {
  const deny = (error) => ({ status: 403, error })
  if (!isLoopbackAddress(req.socket?.remoteAddress)) return deny('The toolbox only answers requests from this computer.')
  if (!isLoopbackHost(req.headers.host)) return deny('Open the toolbox at localhost, not another host name.')
  if (!api) return null

  const origin = req.headers.origin
  const site = req.headers['sec-fetch-site']
  if (origin && origin !== selfOrigin(req)) return deny('Cross-origin request refused.')
  if (site && site !== 'same-origin' && site !== 'none') return deny('Cross-site request refused.')
  if (!mutating) return null

  if (origin !== selfOrigin(req)) return deny('Missing or wrong Origin.')
  let ref
  try { ref = new URL(req.headers.referer || '') } catch { return deny('Missing Referer.') }
  if (ref.origin !== origin || !(ref.pathname === route || ref.pathname.startsWith(route + '/'))) {
    return deny('Only the toolbox page can do that.')
  }
  if (req.headers['x-lodestar-tools'] !== '1') return deny('Missing X-Lodestar-Tools header.')
  if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return deny('Expected a JSON body.')
  return null
}
