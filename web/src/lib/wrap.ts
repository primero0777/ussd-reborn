/**
 * Splits one line into wrap units at spaces. A space inside a French-formatted
 * number ("25 000", "1 000 000") does not split, so amounts stay on one line.
 */
function toUnits(line: string): string[] {
  const units: string[] = [];
  for (const word of line.split(' ')) {
    const prev = units[units.length - 1];
    if (prev !== undefined && /\d$/.test(prev) && /^\d{3}(?!\d)/.test(word)) {
      units[units.length - 1] = `${prev} ${word}`;
    } else {
      units.push(word);
    }
  }
  return units;
}

/**
 * Word-wraps `body` at `width` columns, preserving explicit line breaks.
 * Lines break at spaces; the space at a break is dropped. A unit is cut
 * only when it is longer than `width` on its own.
 */
export function wrap(body: string, width: number): string[] {
  const out: string[] = [];
  for (const line of body.split('\n')) {
    let current = '';
    let started = false; // `current` holds content of this output line
    let afterBreak = false; // the previous unit was moved to a new line

    for (let unit of toUnits(line)) {
      if (started && current.length + 1 + unit.length <= width) {
        current += ` ${unit}`;
        continue;
      }
      if (started) {
        out.push(current);
        afterBreak = true;
      }
      // Leading spaces of a wrapped line are dropped, not those of the source line.
      if (afterBreak && unit === '') {
        started = false;
        current = '';
        continue;
      }
      while (unit.length > width) {
        out.push(unit.slice(0, width));
        unit = unit.slice(width);
        afterBreak = true;
      }
      current = unit;
      started = true;
    }
    out.push(current);
  }
  return out;
}
