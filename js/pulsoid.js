// Pulsoid heart rate (v71): a second way to get live heart rate into the game, with no phone page.
// Players who already use the free Pulsoid app (Apple Watch, Galaxy Watch, Garmin, Polar, Whoop,
// any chest strap...) sign in once; the headset then reads their heart rate straight from
// Pulsoid's real-time WebSocket. Docs: https://docs.pulsoid.net/
//
// Getting a token on a static site (no server):
//   - "Sign in with Pulsoid": the OAuth implicit grant. Needs a registered API client
//     (https://pulsoid.net/ui/api-clients) with this page's URL as its redirect URI; put its
//     client id in PULSOID_CLIENT_ID below (or open the game once with ?pulsoid_client=ID).
//   - "Paste a token": a personal token from https://pulsoid.net/ui/keys (a Pulsoid BRO feature).
// Pulsoid's device-code login would be nicer in a headset, but its endpoints send no CORS headers,
// so a web page can't use it.

export const PULSOID_CLIENT_ID = 'acee12ec-b133-4aa4-85cc-531dae08ba0d'; // public client id ("PulseZone VR"); redirect URIs: /pulsezone/ and /pulsezone/index.html
const TOKEN_KEY = 'pulsezone.pulsoid.token';
const CLIENT_KEY = 'pulsezone.pulsoid.client';
const STATE_KEY = 'pulsezone.pulsoid.state';
const WS_URL = 'wss://dev.pulsoid.net/api/v2/data/real_time';

function get(key) { try { return localStorage.getItem(key) || ''; } catch { return ''; } }
function put(key, v) { try { if (v) localStorage.setItem(key, v); else localStorage.removeItem(key); } catch { /* private mode */ } }

/** The client id to sign in with: the built-in one, or one saved from ?pulsoid_client=. */
export function pulsoidClientId(search = '') {
  const fromUrl = new URLSearchParams(search).get('pulsoid_client');
  if (fromUrl) put(CLIENT_KEY, fromUrl.trim());
  return PULSOID_CLIENT_ID || get(CLIENT_KEY);
}

/** Where "Sign in with Pulsoid" sends the browser. */
export function pulsoidAuthorizeUrl(clientId, redirectUri, state) {
  const q = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: 'token', scope: 'data:heart_rate:read', state });
  return `https://pulsoid.net/oauth2/authorize?${q}`;
}

/**
 * Read the token Pulsoid hands back in the URL fragment. Its docs show the fragment as
 * "#token=token_type=bearer&access_token=...", so look for access_token anywhere in it.
 * Returns { token, state, expiresIn } or null.
 */
export function parsePulsoidRedirect(hash) {
  const h = String(hash || '').replace(/^#/, '');
  if (!/access_token=/.test(h)) return null;
  const q = new URLSearchParams(h.replace(/^token=/, ''));
  const token = q.get('access_token');
  if (!token) return null;
  return { token, state: q.get('state') || '', expiresIn: Number(q.get('expires_in')) || 0 };
}

/** One message from the WebSocket -> BPM, or null. Accepts v2 ({heartRate:{bpm}}) and v1 ({data:{heart_rate}}). */
export function bpmFromPulsoidMessage(text) {
  let m;
  try { m = typeof text === 'string' ? JSON.parse(text) : text; } catch { return null; }
  const bpm = m?.heartRate?.bpm ?? m?.data?.heart_rate;
  return Number.isFinite(bpm) && bpm >= 25 && bpm <= 250 ? Math.round(bpm) : null;
}

/** Pull a token out of whatever was pasted: the bare token or a URL/fragment containing access_token. */
export function tokenFromInput(text) {
  const t = String(text || '').trim();
  const m = t.match(/access_token=([A-Za-z0-9._-]+)/);
  if (m) return m[1];
  return /^[A-Za-z0-9._-]{16,}$/.test(t) ? t : '';
}

/**
 * The live connection. state: 'off' (no token) | 'connecting' | 'live' | 'bad-token' | 'retrying'
 */
export class PulsoidLink {
  constructor({ onBpm = () => {}, onChange = () => {}, WebSocketImpl = globalThis.WebSocket } = {}) {
    this.onBpm = onBpm;
    this.onChange = onChange;
    this.WS = WebSocketImpl;
    this.token = get(TOKEN_KEY);
    this.state = 'off';
    this.ws = null;
    this.delay = 1000;
    this.timer = 0;
    this.lastAt = 0;
  }

  get hasToken() { return !!this.token; }

  /** After a sign-in redirect: keep the token and tidy the address bar. Returns true if one was found. */
  takeRedirect(loc = globalThis.location, history = globalThis.history) {
    const got = parsePulsoidRedirect(loc?.hash);
    if (!got) return false;
    const want = get(STATE_KEY);
    put(STATE_KEY, '');
    if (want && got.state && want !== got.state) return false; // not a sign-in we started
    this.setToken(got.token);
    try { history?.replaceState(null, '', loc.pathname + loc.search); } catch { /* ignore */ }
    return true;
  }

  /** Start "Sign in with Pulsoid" (leaves this page and comes back with a token). */
  signIn(clientId, loc = globalThis.location) {
    const state = Math.random().toString(36).slice(2, 10);
    put(STATE_KEY, state);
    loc.href = pulsoidAuthorizeUrl(clientId, loc.origin + loc.pathname, state);
  }

  setToken(token) {
    this.token = String(token || '').trim();
    put(TOKEN_KEY, this.token);
    this.delay = 1000;
    this.start();
  }

  forget() { this.setToken(''); }

  start() {
    clearTimeout(this.timer);
    if (this.ws) { const old = this.ws; this.ws = null; try { old.close(); } catch { /* ignore */ } }
    if (!this.token) { this.set('off'); return; }
    if (typeof this.WS !== 'function') { this.set('retrying'); return; }
    this.set('connecting');
    let ws;
    try { ws = new this.WS(`${WS_URL}?access_token=${encodeURIComponent(this.token)}&types=heart_rate`); } catch { this.retry(); return; }
    this.ws = ws;
    let opened = false;
    ws.onopen = () => { opened = true; this.delay = 1000; };
    ws.onmessage = (e) => {
      const bpm = bpmFromPulsoidMessage(e.data);
      if (bpm == null) return;
      this.lastAt = performance.now();
      if (this.state !== 'live') this.set('live');
      this.onBpm(bpm);
    };
    ws.onclose = (e) => {
      if (this.ws !== ws) return;
      this.ws = null;
      // A refused handshake with a bad/expired token closes before it opens (often code 1006);
      // after a few of those in a row, ask the player to sign in again instead of retrying forever.
      if (!opened) this.failures = (this.failures || 0) + 1; else this.failures = 0;
      if (e?.code === 4001 || e?.code === 1008 || this.failures >= 4) { this.set('bad-token'); return; }
      this.retry();
    };
    ws.onerror = () => { /* onclose follows */ };
  }

  retry() {
    this.set('retrying');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.start(), this.delay);
    this.delay = Math.min(this.delay * 2, 30000);
  }

  /** Seconds since the last reading (Infinity if none yet). */
  get quietFor() { return this.lastAt ? (performance.now() - this.lastAt) / 1000 : Infinity; }

  set(state) {
    if (state === this.state) return;
    this.state = state;
    this.onChange(this);
  }
}
