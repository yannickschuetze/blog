import type { APIContext } from 'astro';
import type { ResultSetHeader, RowDataPacket } from 'mysql2';
import { db } from './db';
import { clientKey } from './auth';

/**
 * Small in-memory budget per address so nobody can pump a counter with a loop.
 * Nothing is stored: the address only lives in this map for the window.
 */
const WINDOW_MS = 10 * 60 * 1000;
const buckets = new Map<string, { n: number; until: number }>();

function spend(key: string, limit: number): boolean {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.until < now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.until < now) {
    buckets.set(key, { n: 1, until: now + WINDOW_MS });
    return true;
  }
  b.n += 1;
  return b.n <= limit;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });

function parseNr(raw: string | undefined): number | null {
  return raw && /^\d{1,6}$/.test(raw) ? Number(raw) : null;
}

async function read(nr: number) {
  const [rows] = await db().query<RowDataPacket[]>(
    "SELECT views, likes FROM posts WHERE nr = ? AND status = 'published' LIMIT 1",
    [nr],
  );
  return rows[0] ? { views: Number(rows[0].views), likes: Number(rows[0].likes) } : null;
}

/** POST /api/views/:nr counts one read. The browser makes sure it only asks once a day per post. */
export async function countView(ctx: APIContext) {
  const nr = parseNr(ctx.params.nr);
  if (nr === null) return json({ error: 'not found' }, 404);
  if (!spend(`v:${clientKey(ctx.request, ctx.clientAddress)}`, 60)) return json({ error: 'slow down' }, 429);
  const [res] = await db().query<ResultSetHeader>(
    "UPDATE posts SET views = views + 1, updated_at = updated_at WHERE nr = ? AND status = 'published'",
    [nr],
  );
  if (res.affectedRows === 0) return json({ error: 'not found' }, 404);
  return json(await read(nr));
}

/** POST /api/likes/:nr with {"on": true|false} gives or takes back one heart. */
export async function toggleLike(ctx: APIContext) {
  const nr = parseNr(ctx.params.nr);
  if (nr === null) return json({ error: 'not found' }, 404);
  if (!ctx.request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'bad request' }, 415);
  let on: unknown;
  try {
    on = (await ctx.request.json())?.on;
  } catch {
    return json({ error: 'bad request' }, 400);
  }
  if (typeof on !== 'boolean') return json({ error: 'bad request' }, 400);
  if (!spend(`l:${clientKey(ctx.request, ctx.clientAddress)}`, 30)) return json({ error: 'slow down' }, 429);
  const [res] = await db().query<ResultSetHeader>(
    `UPDATE posts SET likes = ${on ? 'likes + 1' : 'GREATEST(likes, 1) - 1'}, updated_at = updated_at
     WHERE nr = ? AND status = 'published'`,
    [nr],
  );
  if (res.affectedRows === 0) return json({ error: 'not found' }, 404);
  return json(await read(nr));
}
