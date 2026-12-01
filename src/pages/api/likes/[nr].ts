import type { APIRoute } from 'astro';
import { toggleLike } from '../../../lib/counters';

export const POST: APIRoute = (ctx) => toggleLike(ctx);
