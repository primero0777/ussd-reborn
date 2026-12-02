/** Hard-wraps `body` every `width` characters, preserving explicit line breaks. */
export function wrap(body: string, width: number): string[] {
  const out: string[] = [];
  for (const line of body.split('\n')) {
    if (line.length === 0) {
      out.push('');
      continue;
    }
    for (let i = 0; i < line.length; i += width) {
      out.push(line.slice(i, i + width));
    }
  }
  return out;
}
