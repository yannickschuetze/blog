import type { APIRoute } from 'astro';
import { countView } from '../../../lib/counters';

export const POST: APIRoute = (ctx) => countView(ctx);
