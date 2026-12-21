// SPDX-License-Identifier: AGPL-3.0-only
const MAX_PACKAGE_BYTES = 24 * 1024 * 1024;
const MAX_AUDIO_BYTES = 8 * 1024 * 1024;
const MAX_ITEMS = 12;
const RETENTION_SECONDS = 30 * 24 * 60 * 60;
const CATEGORIES = new Set(['irmao', 'amigo', 'familia', 'esposa', 'namorada']);
const MEDIA_TYPES = new Map([
  ['image/jpeg', 'image'],
  ['image/png', 'image'],
  ['image/webp', 'image'],
  ['image/avif', 'image'],
  ['audio/mpeg', 'audio'],
  ['video/mp4', 'video'],
  ['video/webm', 'video'],
]);

function cors(origin, env) {
  const allowedOrigins = (env.ALLOWED_ORIGIN || '').split(',').map((value) => value.trim());
  if (!origin || !allowedOrigins.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function json(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers },
  });
}

async function readPackage(request) {
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_PACKAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return null;
  }
}

function base64ByteLength(value) {
  const match = value.match(/^data:([a-z0-9.+\/-]+);base64,([A-Za-z0-9+/]*={0,2})$/i);
  if (!match) return null;
  const payload = match[2];
  return { type: match[1].toLowerCase(), bytes: Math.floor(payload.length * 3 / 4) - (payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0) };
}

function cleanPackage(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.flowerCode !== 'string'
    || !/^[bzj][A-Za-z0-9_-]{1,8000}$/.test(raw.flowerCode)
    || !Array.isArray(raw.items) || raw.items.length > MAX_ITEMS) return null;

  const items = [];
  for (const item of raw.items) {
    if (!item || typeof item !== 'object' || typeof item.src !== 'string' || typeof item.name !== 'string') return null;
    const media = base64ByteLength(item.src);
    if (!media || media.bytes < 1 || MEDIA_TYPES.get(media.type) !== item.type) return null;
    if (media.type === 'audio/mpeg' && media.bytes > MAX_AUDIO_BYTES) return null;
    if (media.bytes > MAX_PACKAGE_BYTES) return null;
    items.push({ type: item.type, name: item.name.slice(0, 120), src: item.src });
  }

  return {
    flowerCode: raw.flowerCode,
    category: CATEGORIES.has(raw.category) ? raw.category : 'familia',
    recipient: typeof raw.recipient === 'string' ? raw.recipient.slice(0, 80) : '',
    sender: typeof raw.sender === 'string' ? raw.sender.slice(0, 80) : '',
    date: typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) ? raw.date : '',
    message: typeof raw.message === 'string' ? raw.message.slice(0, 500) : '',
    youtube: typeof raw.youtube === 'string' && /^[\w-]{11}$/.test(raw.youtube) ? raw.youtube : '',
    items,
  };
}

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

function giftPage(data, env) {
  const page = new URL(env.FLOWER_PAGE_URL || 'https://comoconhecisuamae.github.io/Flores/flores.html');
  page.hash = data.flowerCode;
  const heading = data.recipient ? `Um presente para ${escapeHtml(data.recipient)}` : 'Um presente para você';
  const sender = data.sender ? `<p class="from">Com carinho, ${escapeHtml(data.sender)}</p>` : '';
  const date = data.date ? `<time datetime="${escapeHtml(data.date)}">${escapeHtml(new Date(`${data.date}T12:00:00Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' }))}</time>` : '';
  const media = data.items.map((item) => {
    if (item.type === 'image') return `<figure><img src="${item.src}" alt="${escapeHtml(item.name || 'Foto do presente')}" loading="lazy"><figcaption>${escapeHtml(item.name)}</figcaption></figure>`;
    if (item.type === 'audio') return `<section><p>${escapeHtml(item.name || 'Música')}</p><audio src="${item.src}" controls loop preload="metadata"></audio></section>`;
    return `<section><p>${escapeHtml(item.name || 'Vídeo')}</p><video src="${item.src}" controls playsinline preload="metadata"></video></section>`;
  }).join('');
  const youtube = data.youtube ? `<iframe class="youtube" src="https://www.youtube-nocookie.com/embed/${data.youtube}?loop=1&playlist=${data.youtube}&rel=0" title="Música" allow="encrypted-media; picture-in-picture" allowfullscreen></iframe>` : '';
  const frameOrigin = page.origin;
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>${heading}</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:linear-gradient(160deg,#2a0710,#14040a 70%);color:#f6e7e4;font:16px/1.5 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:20px 16px 48px}h1{font:400 2rem/1.2 Georgia,serif;color:#f6d9d4}header{text-align:center}header p{white-space:pre-wrap;overflow-wrap:anywhere}time,.from{color:#e8a6ab}iframe.flower{display:block;width:100%;height:min(78vh,760px);border:0;border-radius:20px;background:#1a0509}section.media{display:grid;gap:14px;margin-top:22px}img,video,audio{display:block;max-width:100%;width:100%;border-radius:14px}figure{margin:0}figcaption{font-size:.9rem;color:#f6d9d4}iframe.youtube{width:100%;aspect-ratio:16/9;border:0;border-radius:14px}footer{margin-top:24px;text-align:center;color:#e8a6ab}
</style></head><body><main><header><h1>${heading}</h1>${date}<p>${escapeHtml(data.message)}</p>${sender}</header><iframe class="flower" src="${escapeHtml(page.href)}" title="A flor do presente" loading="eager" allow="fullscreen"></iframe><section class="media">${youtube}${media}</section><footer>Este presente ficará disponível por 30 dias.</footer></main></body></html>`;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': `default-src 'none'; img-src data:; media-src data:; frame-src ${frameOrigin} https://www.youtube-nocookie.com; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'`,
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const url = new URL(request.url);
    const headers = cors(origin, env);
    const giftPageRequest = request.method === 'GET' && /^\/g\/[a-f0-9]{12}$/i.test(url.pathname);
    const publicGet = request.method === 'GET' && (!origin && (giftPageRequest || url.pathname === '/health'));
    if (!headers && !publicGet) return new Response('Forbidden', { status: 403 });
    const responseHeaders = headers || {};
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: responseHeaders });

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true }, 200, responseHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/api/gifts') {
      if (!env.GIFTS) return json({ error: 'KV namespace GIFTS is not configured.' }, 503, responseHeaders);
      const raw = await readPackage(request);
      if (!raw) return json({ error: 'The gift package is invalid or exceeds 24 MB.' }, 413, responseHeaders);
      const data = cleanPackage(raw);
      if (!data) return json({ error: 'The gift package contains invalid media or fields.' }, 400, responseHeaders);
      if (new TextEncoder().encode(JSON.stringify(data)).byteLength > MAX_PACKAGE_BYTES) {
        return json({ error: 'The gift package exceeds the 24 MB limit.' }, 413, responseHeaders);
      }

      let code;
      for (let tries = 0; tries < 3; tries++) {
        code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, '0')).join('');
        if (!(await env.GIFTS.get(`gift:${code}`))) break;
        code = null;
      }
      if (!code) return json({ error: 'Could not create a unique gift link. Try again.' }, 503, responseHeaders);

      await env.GIFTS.put(`gift:${code}`, JSON.stringify(data), { expirationTtl: RETENTION_SECONDS });
      return json({ url: `${url.origin}/g/${code}` }, 201, responseHeaders);
    }

    const match = url.pathname.match(/^\/g\/([a-f0-9]{12})$/i);
    if (request.method === 'GET' && match) {
      if (!env.GIFTS) return new Response('Gift storage is not configured.', { status: 503 });
      const raw = await env.GIFTS.get(`gift:${match[1]}`);
      if (!raw) return new Response('Presente não encontrado ou expirado.', { status: 404 });
      let data;
      try {
        data = cleanPackage(JSON.parse(raw));
      } catch {
        data = null;
      }
      if (!data || new TextEncoder().encode(JSON.stringify(data)).byteLength > MAX_PACKAGE_BYTES) {
        return new Response('Presente inválido.', { status: 500 });
      }
      return giftPage(data, env);
    }

    return new Response('Not found', { status: 404, headers: responseHeaders });
  },
};
