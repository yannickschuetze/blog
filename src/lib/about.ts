import type { RowDataPacket } from 'mysql2';
import { db } from './db';

export interface ProfileLine { label: string; value: string }

/** The Freundebuch profile: one "Label: Wert" per line; lines without a colon are skipped. */
export function parseProfile(text: string): ProfileLine[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const i = line.indexOf(':');
      return i > 0 ? { label: line.slice(0, i).trim(), value: line.slice(i + 1).trim() } : null;
    })
    .filter((x): x is ProfileLine => Boolean(x && x.label && x.value))
    .slice(0, 24);
}

const SPOTIFY = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|album|artist|track)\/([A-Za-z0-9]{10,40})(?:[/?#].*)?$/;

/** Turns a normal Spotify share link into its embed address, or null when it is not one. */
export function spotifyEmbed(link: string): string | null {
  const m = link.trim().match(SPOTIFY);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator&theme=0` : null;
}

export async function getPageText(slug: string): Promise<string> {
  const [rows] = await db().query<RowDataPacket[]>('SELECT body FROM pages WHERE slug = ? LIMIT 1', [slug]);
  return rows[0]?.body ?? '';
}
