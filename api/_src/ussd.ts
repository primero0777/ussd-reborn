import type { VercelRequest, VercelResponse } from '@vercel/node';
import { handleUssdAsync, type Deps } from 'ussd-core';
import { makeGeminiAiFromEnv } from './gemini-client';
import { parseGatewayRequest } from './parse-request';
import { formatGatewayResponse, type GatewayHttpResponse, type UssdSource } from './respond-format';

export type GatewayInput = {
  method: string | undefined;
  contentType: string | undefined;
  rawBody: string;
};

const INVALID_REQUEST_BODY = 'END Requête invalide.';

function plainText(status: number, body: string): GatewayHttpResponse {
  return { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body };
}

/** Discreet server log: the reason only, never the key or the question. */
function logFallback(reason: string): void {
  console.warn(`[ai] fallback used: ${reason}`);
}

/**
 * Framework-free core of the endpoint. Pure and stateless, so tests and the
 * Vite dev middleware can call it in-process.
 */
export async function handleGatewayRequest(
  input: GatewayInput,
  deps?: Deps,
): Promise<GatewayHttpResponse> {
  if (input.method !== 'POST') {
    return { status: 405, headers: { Allow: 'POST' }, body: '' };
  }

  const parsed = parseGatewayRequest(input.contentType, input.rawBody);
  if (parsed === 'malformed') return plainText(400, INVALID_REQUEST_BODY);
  if (parsed === 'unsupported-content-type') return plainText(415, INVALID_REQUEST_BODY);

  // Only `text` reaches the Core; sessionId, serviceCode and phoneNumber are ignored.
  const { text } = parsed;
  const base = deps ?? { ai: makeGeminiAiFromEnv(), onFallback: logFallback };
  let source: UssdSource = 'core';
  const result = await handleUssdAsync(
    { text },
    {
      ...base,
      onSource: (s) => {
        source = s;
        base.onSource?.(s);
      },
    },
  );
  return formatGatewayResponse(result, source);
}

/** Returns the raw request body, whether or not Vercel already parsed it. */
async function readBody(req: VercelRequest): Promise<string> {
  const pre: unknown = req.body;
  if (typeof pre === 'string') return pre;
  if (Buffer.isBuffer(pre)) return pre.toString('utf8');
  if (pre !== undefined && pre !== null && typeof pre === 'object') {
    const type = String(req.headers['content-type'] ?? '').toLowerCase();
    if (type.includes('application/x-www-form-urlencoded')) {
      return new URLSearchParams(pre as Record<string, string>).toString();
    }
    return JSON.stringify(pre);
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const rawBody = req.method === 'POST' ? await readBody(req) : '';
  const { status, headers, body } = await handleGatewayRequest({
    method: req.method,
    contentType: req.headers['content-type'],
    rawBody,
  });
  res.status(status);
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  return res.send(body);
}
