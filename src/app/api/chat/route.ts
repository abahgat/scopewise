/**
 * POST /api/chat — Vercel AI SDK streaming endpoint wired to Gemini 2.0 Flash
 * with the ScopeWise tool set. In-memory per-IP rate limit of 30 req/hr so
 * judges replaying the demo don't burn through the free tier.
 */

import { NextRequest } from 'next/server';
import { streamText, type CoreMessage } from 'ai';
import { google } from '@ai-sdk/google';
import { SYSTEM_PROMPT } from '@/lib/ai/system-prompt';
import { tools } from '@/lib/ai/tools';

export const runtime = 'nodejs';
export const maxDuration = 30;

const WINDOW_MS = 60 * 60 * 1000;
const LIMIT = 30;

const buckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(ip: string): { ok: boolean; retryAfter?: number } {
  const now = Date.now();
  const b = buckets.get(ip);
  if (!b || b.resetAt < now) {
    buckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return { ok: true };
  }
  if (b.count >= LIMIT) {
    return { ok: false, retryAfter: Math.ceil((b.resetAt - now) / 1000) };
  }
  b.count += 1;
  return { ok: true };
}

function clientIp(req: NextRequest): string {
  const h = req.headers;
  const xff = h.get('x-forwarded-for');
  if (xff) return xff.split(',')[0]!.trim();
  return h.get('x-real-ip') ?? 'anonymous';
}

export async function POST(req: NextRequest) {
  if (process.env.NEXT_PUBLIC_CHAT_ENABLED !== '1') {
    return Response.json(
      {
        error:
          'Chat is disabled on this deployment. See the walkthrough video for examples.',
        reason: 'chat_disabled',
      },
      { status: 503 },
    );
  }

  if (!process.env.GOOGLE_API_KEY) {
    return Response.json(
      {
        error:
          'GOOGLE_API_KEY not configured. Set it in the environment to enable the ScopeWise chat agent.',
        reason: 'chat_unconfigured',
      },
      { status: 503 },
    );
  }

  const ip = clientIp(req);
  const rl = rateLimit(ip);
  if (!rl.ok) {
    return Response.json(
      {
        error: `Rate limit exceeded. Try again in ${rl.retryAfter}s.`,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(rl.retryAfter ?? 60),
        },
      },
    );
  }

  let body: { messages?: CoreMessage[] };
  try {
    body = (await req.json()) as { messages?: CoreMessage[] };
  } catch {
    return Response.json({ error: 'Invalid JSON body.' }, { status: 400 });
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return Response.json(
      { error: 'Missing `messages` array.' },
      { status: 400 },
    );
  }

  const result = streamText({
    model: google('gemini-2.0-flash-exp'),
    system: SYSTEM_PROMPT,
    messages,
    tools,
    maxSteps: 5,
    temperature: 0.2,
  });

  return result.toDataStreamResponse();
}
