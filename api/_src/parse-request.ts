export type GatewayFields = {
  sessionId: string;
  serviceCode: string;
  phoneNumber: string;
  text: string;
};

/**
 * Parses an Africa's Talking gateway body (form-encoded or JSON).
 * Never throws: callers map 'malformed' to 400 and 'unsupported-content-type' to 415.
 */
export function parseGatewayRequest(
  contentType: string | undefined,
  rawBody: string,
): GatewayFields | 'unsupported-content-type' | 'malformed' {
  try {
    const type = (contentType ?? '').toLowerCase();
    if (type.includes('application/x-www-form-urlencoded')) {
      return parseForm(rawBody);
    }
    if (type.includes('application/json')) {
      return parseJson(rawBody);
    }
    return 'unsupported-content-type';
  } catch {
    return 'malformed';
  }
}

function parseForm(rawBody: string): GatewayFields | 'malformed' {
  try {
    const params = new URLSearchParams(rawBody);
    return {
      sessionId: params.get('sessionId') ?? '',
      serviceCode: params.get('serviceCode') ?? '',
      phoneNumber: params.get('phoneNumber') ?? '',
      text: params.get('text') ?? '',
    };
  } catch {
    return 'malformed';
  }
}

function parseJson(rawBody: string): GatewayFields | 'malformed' {
  try {
    const obj: unknown = JSON.parse(rawBody);
    if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) return 'malformed';
    const rec = obj as Record<string, unknown>;
    return {
      sessionId: String(rec.sessionId ?? ''),
      serviceCode: String(rec.serviceCode ?? ''),
      phoneNumber: String(rec.phoneNumber ?? ''),
      text: String(rec.text ?? ''),
    };
  } catch {
    return 'malformed';
  }
}
