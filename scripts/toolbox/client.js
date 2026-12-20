// Served at /__tools/client.js — the one way tool pages talk to their APIs.
// Adds the header and JSON body that the toolbox's security checks expect.
window.LodestarTools = {
  async call(tool, action, { method = 'GET', body } = {}) {
    const headers = { 'X-Lodestar-Tools': '1' }
    if (method !== 'GET') headers['Content-Type'] = 'application/json'
    const res = await fetch(`/__tools/api/${tool}/${action}`, {
      method, headers, cache: 'no-store', credentials: 'same-origin',
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    })
    let data
    try { data = await res.json() } catch { data = { error: `HTTP ${res.status}` } }
    if (!res.ok || data?.error) throw new Error(data?.error || `HTTP ${res.status}`)
    return data
  },
  get(tool, action) { return this.call(tool, action) },
  post(tool, action, body) { return this.call(tool, action, { method: 'POST', body }) },
}
