import { put, list, del } from '@vercel/blob';
import { timingSafeEqual } from 'node:crypto';

const PREFIX = 'clip/';
const MAX_BYTES = 4.4 * 1024 * 1024; // Vercel function request body limit is ~4.5 MB

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

function authed(request) {
  const expected = process.env.CLIPBOARD_PASSWORD || '';
  if (!expected) return false;
  let given = '';
  try { given = decodeURIComponent(request.headers.get('x-clipboard-key') || ''); } catch { return false; }
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/bmp': 'bmp', 'image/avif': 'avif' };

export async function GET(request) {
  if (!authed(request)) return json({ error: 'unauthorized' }, 401);
  const items = [];
  let cursor;
  do {
    const r = await list({ prefix: PREFIX, cursor, limit: 1000 });
    for (const b of r.blobs) {
      items.push({
        id: b.pathname,
        url: b.url,
        type: /\.txt$/i.test(b.pathname) ? 'text' : 'image',
        created: new Date(b.uploadedAt).getTime(),
        size: b.size,
      });
    }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor && items.length < 500);
  items.sort((a, b) => b.created - a.created);
  return json({ items });
}

export async function POST(request) {
  if (!authed(request)) return json({ error: 'unauthorized' }, 401);
  const url = new URL(request.url);
  const type = url.searchParams.get('type');
  if (Number(request.headers.get('content-length') || 0) > MAX_BYTES) return json({ error: 'File too large (max ~4 MB)' }, 413);
  const body = Buffer.from(await request.arrayBuffer());
  if (!body.length) return json({ error: 'empty' }, 400);
  if (body.length > MAX_BYTES) return json({ error: 'File too large (max ~4 MB)' }, 413);

  if (type === 'text') {
    const blob = await put(`${PREFIX}${Date.now()}.txt`, body, {
      access: 'public', addRandomSuffix: true, contentType: 'text/plain; charset=utf-8',
    });
    return json({ ok: true, url: blob.url });
  }
  if (type === 'image') {
    const ct = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ct.startsWith('image/')) return json({ error: 'not an image' }, 400);
    const ext = EXT[ct] || ct.split('/')[1].replace(/[^a-z0-9]/g, '') || 'png';
    const name = (url.searchParams.get('name') || 'image')
      .replace(/\.[^.]*$/, '').replace(/[^a-z0-9_-]/gi, '-').slice(0, 40) || 'image';
    const blob = await put(`${PREFIX}${Date.now()}-${name}.${ext}`, body, {
      access: 'public', addRandomSuffix: true, contentType: ct,
    });
    return json({ ok: true, url: blob.url });
  }
  return json({ error: 'bad type' }, 400);
}

export async function DELETE(request) {
  if (!authed(request)) return json({ error: 'unauthorized' }, 401);
  let urls = [];
  try { urls = (await request.json()).urls || []; } catch { return json({ error: 'bad body' }, 400); }
  const ok = urls.filter((u) => {
    try {
      const x = new URL(u);
      return x.hostname.endsWith('blob.vercel-storage.com') && x.pathname.startsWith('/' + PREFIX);
    } catch { return false; }
  });
  if (ok.length) await del(ok);
  return json({ ok: true, deleted: ok.length });
}
