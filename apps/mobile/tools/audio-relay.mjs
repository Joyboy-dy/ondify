// Dev only: Android's player refuses http://, so a dev build streams its audio through an https
// tunnel (ngrok http 3192) to this relay. It passes on nothing but a track's audio, which still
// needs the API's media ticket: the sign-in, the library and the accounts stay local.
// Run: bun tools/audio-relay.mjs   (API on 3191, relay on 3192)
const API = process.env.API_ORIGIN ?? 'http://127.0.0.1:3191';
const AUDIO = /^\/api\/tracks\/[^/]+\/audio$/;

Bun.serve({
  port: Number(process.env.RELAY_PORT ?? 3192),
  async fetch(request) {
    const url = new URL(request.url);
    if ((request.method !== 'GET' && request.method !== 'HEAD') || !AUDIO.test(url.pathname)) {
      return new Response('Not found', { status: 404 });
    }
    const range = request.headers.get('range');
    const answer = await fetch(`${API}${url.pathname}${url.search}`, {
      method: request.method,
      headers: range ? { range } : {},
    });
    return new Response(answer.body, { status: answer.status, headers: answer.headers });
  },
});
console.log('Relais audio prêt sur le port 3192.');
