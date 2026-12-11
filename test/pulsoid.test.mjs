// v71: Pulsoid heart-rate input (pure parts + the reconnect logic with a fake WebSocket).
globalThis.localStorage = { d: {}, getItem(k) { return this.d[k] ?? null; }, setItem(k, v) { this.d[k] = String(v); }, removeItem(k) { delete this.d[k]; } };
globalThis.performance ??= { now: () => Date.now() };
const { parsePulsoidRedirect, bpmFromPulsoidMessage, tokenFromInput, pulsoidAuthorizeUrl, pulsoidClientId, PulsoidLink } = await import('../js/pulsoid.js');
let fails = 0;
const check = (ok, what) => { console.log(`  [${ok ? 'ok' : 'FAIL'}] ${what}`); if (!ok) fails++; };

const tok = 'a1b2c3d4-e5f6-7890-abcd-ef0123456789';
check(parsePulsoidRedirect(`#token=token_type=bearer&access_token=${tok}&expires_in=90000&scope=data:heart_rate:read&state=xy`)?.token === tok, 'reads the token from the documented odd fragment');
check(parsePulsoidRedirect(`#access_token=${tok}&state=xy`)?.state === 'xy', 'reads a plain fragment and its state');
check(parsePulsoidRedirect('#nothing') === null && parsePulsoidRedirect('') === null, 'no token -> null');
check(bpmFromPulsoidMessage('{"type":"heart_rate","timestamp":"x","heartRate":{"bpm":85}}') === 85, 'v2 message -> 85');
check(bpmFromPulsoidMessage('{"measured_at":1,"data":{"heart_rate":140}}') === 140, 'v1 message -> 140');
check(bpmFromPulsoidMessage('{"heartRate":{"bpm":0}}') === null && bpmFromPulsoidMessage('junk') === null, 'zero or junk -> null');
check(tokenFromInput(`  ${tok} `) === tok && tokenFromInput(`https://x/#access_token=${tok}&a=1`) === tok && tokenFromInput('hi') === '', 'paste: bare token or URL, rejects junk');
const u = new URL(pulsoidAuthorizeUrl('cid', 'https://cremdelacrimi.github.io/pulsezone/', 's1'));
check(u.origin === 'https://pulsoid.net' && u.searchParams.get('response_type') === 'token' && u.searchParams.get('scope') === 'data:heart_rate:read' && u.searchParams.get('redirect_uri') === 'https://cremdelacrimi.github.io/pulsezone/', 'authorize URL has the implicit-grant params');
check(pulsoidClientId('?pulsoid_client=abc') === 'abc' && pulsoidClientId('') === 'abc', '?pulsoid_client= is remembered');

// Fake socket.
const made = [];
class FakeWS { constructor(url) { this.url = url; made.push(this); } close() {} }
const got = [];
const timers = [];
globalThis.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
globalThis.clearTimeout = () => {};
const p = new PulsoidLink({ onBpm: (b) => got.push(b), WebSocketImpl: FakeWS });
p.start();
check(p.state === 'off' && made.length === 0, 'no token: stays off, no socket');
p.setToken(tok);
check(made.length === 1 && made[0].url.includes(`access_token=${tok}`) && made[0].url.startsWith('wss://dev.pulsoid.net/api/v2/data/real_time'), 'token: opens the v2 real-time socket');
made[0].onopen(); made[0].onmessage({ data: '{"heartRate":{"bpm":101}}' });
check(p.state === 'live' && got[0] === 101, 'a reading -> live, BPM passed on');
made[0].onclose({ code: 1006 });
check(p.state === 'retrying' && timers.at(-1).ms === 1000, 'drop after opening -> retry in 1 s');
for (let i = 0; i < 4; i++) { timers.at(-1).fn(); made.at(-1).onclose({ code: 1006 }); }
check(p.state === 'bad-token', 'four refusals in a row -> ask to sign in again');
const tr = { replaced: '' };
localStorage.setItem('pulsezone.pulsoid.state', 'zz');
const p2 = new PulsoidLink({ WebSocketImpl: FakeWS });
check(p2.takeRedirect({ hash: `#access_token=${tok}&state=zz`, pathname: '/pulsezone/', search: '' }, { replaceState: (a, b, url) => { tr.replaced = url; } }) && tr.replaced === '/pulsezone/', 'sign-in redirect: keeps the token, cleans the address');
p.forget();
check(p.state === 'off' && !localStorage.getItem('pulsezone.pulsoid.token'), 'disconnect forgets the token');
console.log(fails ? `${fails} CHECK(S) FAILED` : 'ALL CHECKS PASSED');
process.exit(fails ? 1 : 0);
