/**
 * Kannel hands over an Amharic SMS (UCS-2) as the raw UTF-16BE bytes in %a, not as UTF-8. Read
 * the text from the raw query string so those bytes survive, then decode it the way it was sent.
 */
export function kannelText(rawUrl: string, coding?: string, charset?: string): string | undefined {
  const query = rawUrl.split('?')[1] ?? '';
  const pair = query.split('&').find((part) => part.startsWith('text='));
  if (pair === undefined) return undefined;
  const bytes = percentBytes(pair.slice('text='.length));

  const unicode = coding === '2' || /^(utf-?16|ucs-?2)/i.test(charset ?? '');
  if (unicode) return utf16be(bytes);
  if (/^(iso-?8859-?1|latin-?1|windows-?1252)$/i.test(charset ?? '')) {
    return bytes.toString('latin1');
  }

  const utf8 = bytes.toString('utf8');
  // Without %c and %C in the callback URL: UTF-16BE text shows up as control characters (the high
  // byte of an Ethiopic letter is 0x12 or 0x13, of a Latin letter 0x00).
  if (bytes.length % 2 === 0 && CONTROL.test(utf8)) return utf16be(bytes);
  return utf8;
}

// Control characters other than tab, line feed and carriage return.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/;

function utf16be(bytes: Buffer): string {
  const even = bytes.subarray(0, bytes.length - (bytes.length % 2));
  return Buffer.from(even).swap16().toString('utf16le');
}

/** Percent-decoding into bytes; "+" is a space in a query string. */
function percentBytes(encoded: string): Buffer {
  const out: number[] = [];
  for (let i = 0; i < encoded.length; i++) {
    const char = encoded[i];
    if (char === '%' && /^[0-9a-f]{2}$/i.test(encoded.slice(i + 1, i + 3))) {
      out.push(parseInt(encoded.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (char === '+') {
      out.push(0x20);
    } else {
      out.push(...Buffer.from(char ?? '', 'utf8'));
    }
  }
  return Buffer.from(out);
}

/** True when the reply needs Unicode (UCS-2): anything outside plain ASCII. */
export function needsUnicode(text: string): boolean {
  return /[^\x20-\x7e\n\r]/.test(text);
}

/** GSM 7-bit characters that take two places (an escape plus the character). */
const GSM_EXTENDED = /[\^{}\\[~\]|]/g;

/**
 * How many SMS parts Kannel uses for a message: plain text holds 160 GSM characters (153 a part
 * when split), Unicode 70 (67 a part). The SMPP link sends everything as Unicode (see toParts).
 */
export function kannelParts(text: string): number {
  if (needsUnicode(text)) return text.length <= 70 ? 1 : Math.ceil(text.length / 67);
  const units = text.length + (text.match(GSM_EXTENDED)?.length ?? 0);
  return units <= 160 ? 1 : Math.ceil(units / 153);
}
