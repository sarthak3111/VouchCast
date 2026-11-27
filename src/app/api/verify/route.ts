import { createHash } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { Verdict, VerifyResponse, VerifyStreamEvent } from '@/types/vouchcast';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const FIRECRAWL_ENDPOINT = 'https://api.firecrawl.dev/v1/scrape';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';
const ELEVENLABS_VOICE_ID = 'JBFqnCBsd6RMkjVDRZzb';
const ELEVENLABS_ENDPOINT = `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}?output_format=mp3_44100_128`;

const MAX_MARKDOWN_CHARS = 8000;
const VALID_VERDICTS: ReadonlySet<Verdict> = new Set<Verdict>([
  'TRUE',
  'MISLEADING',
  'FALSE',
]);

interface GeminiFactCheckResult {
  verdict: Verdict;
  confidence: number;
  summary: string;
}

function getRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required server environment variable: ${name}`);
  }
  return value;
}

function validateVerifyInput(body: unknown): { url: string; claim: string } {
  if (!body || typeof body !== 'object') {
    throw new Error('Request body must be a JSON object with url and claim.');
  }

  const { url, claim } = body as Record<string, unknown>;
  if (typeof url !== 'string' || !url.trim()) {
    throw new Error('A valid source URL is required.');
  }
  if (typeof claim !== 'string' || !claim.trim()) {
    throw new Error('A claim to fact-check is required.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url.trim());
  } catch {
    throw new Error('Invalid source URL format.');
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error('Source URL must start with http:// or https://.');
  }

  const trimmedClaim = claim.trim();
  if (trimmedClaim.length > 1000) {
    throw new Error('Claim must be 1,000 characters or fewer.');
  }

  return { url: parsedUrl.toString(), claim: trimmedClaim };
}

async function scrapeWithFirecrawl(url: string, apiKey: string): Promise<string> {
  const response = await fetch(FIRECRAWL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      url,
      formats: ['markdown'],
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    success?: boolean;
    error?: string;
    data?: { markdown?: string };
    markdown?: string;
  } | null;

  if (!response.ok || payload?.success === false) {
    const detail = payload?.error || `HTTP ${response.status}`;
    throw new Error(`Firecrawl scrape failed: ${detail}`);
  }

  const markdown = (payload?.data?.markdown ?? payload?.markdown ?? '').trim();
  if (!markdown) {
    throw new Error('Firecrawl returned empty markdown for the provided URL.');
  }

  return markdown.slice(0, MAX_MARKDOWN_CHARS);
}

function parseGeminiVerdict(rawText: string): GeminiFactCheckResult {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as Partial<GeminiFactCheckResult>;

  const rawVerdict = String(parsed.verdict ?? '').toUpperCase() as Verdict;
  const verdict: Verdict = VALID_VERDICTS.has(rawVerdict)
    ? rawVerdict
    : 'MISLEADING';

  const numericConfidence = Number(parsed.confidence);
  const confidence = Number.isFinite(numericConfidence)
    ? Math.max(0, Math.min(100, Math.round(numericConfidence)))
    : 50;

  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : 'Based on the scraped source evidence, this claim could not be conclusively verified.';

  return { verdict, confidence, summary };
}

async function factCheckWithGemini(
  claim: string,
  markdown: string,
  apiKey: string
): Promise<GeminiFactCheckResult> {
  const prompt = [
    'You are VouchCast, an authoritative broadcast newsroom fact-checker.',
    'Compare the user claim strictly against the provided source markdown evidence.',
    'Respond with strict JSON matching the schema:',
    '- verdict: "TRUE" (directly supported), "MISLEADING" (partially true, lacks crucial context, or unverified by source), or "FALSE" (contradicted by source).',
    '- confidence: integer from 0 to 100.',
    '- summary: a concise 2-sentence spoken-style broadcast verdict suitable for text-to-speech news audio.',
    '',
    `CLAIM: ${claim}`,
    '',
    'SOURCE EVIDENCE (MARKDOWN):',
    markdown,
  ].join('\n');

  const response = await fetch(
    `${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              verdict: {
                type: 'STRING',
                enum: ['TRUE', 'MISLEADING', 'FALSE'],
              },
              confidence: {
                type: 'INTEGER',
              },
              summary: {
                type: 'STRING',
              },
            },
            required: ['verdict', 'confidence', 'summary'],
          },
        },
      }),
    }
  );

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  } | null;

  if (!response.ok) {
    const detail = payload?.error?.message || `HTTP ${response.status}`;
    throw new Error(`Gemini fact-check failed: ${detail}`);
  }

  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Gemini returned an empty fact-check response.');
  }

  return parseGeminiVerdict(text);
}

async function synthesizeWithElevenLabs(
  summary: string,
  apiKey: string
): Promise<string> {
  const response = await fetch(ELEVENLABS_ENDPOINT, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: summary,
      model_id: 'eleven_flash_v2_5',
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `ElevenLabs synthesis failed: HTTP ${response.status}${errText ? ` - ${errText.slice(0, 200)}` : ''}`
    );
  }

  const audioBuffer = Buffer.from(await response.arrayBuffer());
  if (audioBuffer.byteLength === 0) {
    throw new Error('ElevenLabs returned an empty audio stream.');
  }

  return `data:audio/mpeg;base64,${audioBuffer.toString('base64')}`;
}

async function runVerificationPipeline(
  url: string,
  claim: string,
  onStage?: (event: VerifyStreamEvent) => void
): Promise<VerifyResponse> {
  const firecrawlKey = getRequiredEnv('FIRECRAWL_API_KEY');
  const geminiKey = getRequiredEnv('GEMINI_API_KEY');
  const elevenLabsKey = getRequiredEnv('ELEVENLABS_API_KEY');

  onStage?.({
    type: 'stage',
    stage: 'scraping',
    message: '1. Scraping via Firecrawl...',
  });
  const markdown = await scrapeWithFirecrawl(url, firecrawlKey);

  onStage?.({
    type: 'stage',
    stage: 'verifying',
    message: '2. Verifying Evidence...',
  });
  const { verdict, confidence, summary } = await factCheckWithGemini(
    claim,
    markdown,
    geminiKey
  );

  onStage?.({
    type: 'stage',
    stage: 'synthesizing',
    message: '3. Synthesizing Voice Briefing...',
  });
  const audioBase64 = await synthesizeWithElevenLabs(summary, elevenLabsKey);

  const reportHash = createHash('sha256')
    .update(`${url}|${claim}|${verdict}|${summary}`)
    .digest('hex');

  return {
    verdict,
    confidence,
    summary,
    audioBase64,
    reportHash,
  };
}

export async function POST(request: NextRequest) {
  let url: string;
  let claim: string;

  try {
    const body = await request.json();
    ({ url, claim } = validateVerifyInput(body));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Invalid request payload.';
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const wantsStream =
    request.headers.get('accept')?.includes('text/event-stream') ?? false;

  if (!wantsStream) {
    try {
      const result = await runVerificationPipeline(url, claim);
      return NextResponse.json(result, { status: 200 });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Verification pipeline failed.';
      return NextResponse.json({ error: message }, { status: 500 });
    }
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const sendEvent = (event: VerifyStreamEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      };

      try {
        const result = await runVerificationPipeline(url, claim, sendEvent);
        sendEvent({ type: 'result', data: result });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Verification pipeline failed.';
        sendEvent({ type: 'error', error: message });
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
