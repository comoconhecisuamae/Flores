// SPDX-License-Identifier: AGPL-3.0-only
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const RETENTION_SECONDS = 30 * 24 * 60 * 60;
const CONTENT_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/avif',
  'audio/mpeg', 'video/mp4', 'video/webm',
]);

function cors(origin, env) {
  if (!origin || origin !== env.ALLOWED_ORIGIN) return null;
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

async function readLimited(stream) {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_FILE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const url = new URL(request.url);
    const mediaRead = request.method === 'GET' && /^\/media\/[0-9a-f-]{36}$/i.test(url.pathname);
    const headers = cors(origin, env);
    if (!headers && !(mediaRead && !origin)) return new Response('Forbidden', { status: 403 });
    const responseHeaders = headers || {};
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true }, 200, responseHeaders);
    }

    if (request.method === 'POST' && url.pathname === '/upload') {
      const contentType = (request.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase();
      const lengthHeader = request.headers.get('Content-Length');
      const length = lengthHeader === null ? null : Number(lengthHeader);
      if (!CONTENT_TYPES.has(contentType)) return json({ error: 'Unsupported media type' }, 415, headers);
      if (length !== null && (!Number.isSafeInteger(length) || length < 1 || length > MAX_FILE_BYTES)) {
        return json({ error: 'File must be no larger than 25 MB' }, 413, headers);
      }

      if (!request.body) return json({ error: 'Empty file' }, 400, headers);
      const body = await readLimited(request.body);
      if (!body || !body.byteLength || (length !== null && body.byteLength !== length)) {
        return json({ error: 'Invalid file size' }, 413, headers);
      }
      const id = crypto.randomUUID();
      const expiresAt = Math.floor(Date.now() / 1000) + RETENTION_SECONDS;
      await env.MEDIA_BUCKET.put(`media/${id}`, body, {
        httpMetadata: { contentType, cacheControl: 'public, max-age=3600, immutable' },
        customMetadata: { expiresAt: String(expiresAt) },
      });
      return json({ id, url: `${url.origin}/media/${id}`, expiresAt }, 201, headers);
    }

    const match = url.pathname.match(/^\/media\/([0-9a-f-]{36})$/i);
    if (request.method === 'GET' && match) {
      const key = `media/${match[1]}`;
      const object = await env.MEDIA_BUCKET.get(key);
      if (!object) return new Response('Not found', { status: 404, headers: responseHeaders });
      const expiresAt = Number(object.customMetadata?.expiresAt);
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now() / 1000) {
        await env.MEDIA_BUCKET.delete(key);
        return new Response('Expired', { status: 410, headers: responseHeaders });
      }
      const mediaHeaders = new Headers(responseHeaders);
      object.writeHttpMetadata(mediaHeaders);
      mediaHeaders.set('ETag', object.httpEtag);
      mediaHeaders.set('Cache-Control', 'public, max-age=3600, immutable');
      mediaHeaders.set('X-Content-Type-Options', 'nosniff');
      mediaHeaders.set('Content-Security-Policy', "default-src 'none'; sandbox");
      return new Response(object.body, { headers: mediaHeaders });
    }

    return new Response('Not found', { status: 404, headers: responseHeaders });
  },
};
