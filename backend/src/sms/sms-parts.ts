import { randomInt } from 'node:crypto';
import type { Pdu } from 'smpp';

/** SMPP data_coding for UCS-2 (UTF-16 big-endian): needed for Amharic, used for every reply. */
export const UCS2 = 0x08;
/** esm_class flag: the message starts with a user data header (here, the part number). */
export const UDH_INDICATOR = 0x40;
/** esm_class message type bits that mark a delivery report rather than a message from a person. */
const DELIVERY_RECEIPT = 0x04;

/** A UCS-2 SMS holds 70 characters; a part of a longer message 67 (the header takes the rest). */
const SINGLE_UNITS = 70;
const PART_UNITS = 67;

export interface OutgoingPart {
  short_message: Buffer;
  esm_class: number;
}

const ucs2 = (text: string) => Buffer.from(text, 'utf16le').swap16();

/** Splits into pieces of at most size UTF-16 units (what SMS counts), never inside a character. */
export function chunkUnits(text: string, size: number): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    // Do not end on the first half of a surrogate pair.
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end -= 1;
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

/**
 * The message as one or more UCS-2 parts. Longer messages are split with a concatenation header
 * (reference, total, number), so phones show them as one message.
 */
export function toParts(text: string): OutgoingPart[] {
  if (text.length <= SINGLE_UNITS) return [{ short_message: ucs2(text), esm_class: 0 }];
  const chunks = chunkUnits(text, PART_UNITS);
  const reference = randomInt(256);
  return chunks.map((chunk, index) => ({
    short_message: Buffer.concat([
      Buffer.from([0x05, 0x00, 0x03, reference, chunks.length, index + 1]),
      ucs2(chunk),
    ]),
    esm_class: UDH_INDICATOR,
  }));
}

export function isDeliveryReceipt(pdu: Pdu): boolean {
  return typeof pdu.esm_class === 'number' && (pdu.esm_class & 0x3c) === DELIVERY_RECEIPT;
}

/** Part details from a concatenation header, if the message is one part of several. */
export interface PartInfo {
  reference: number;
  total: number;
  number: number;
}

function partInfo(headers: unknown): PartInfo | null {
  if (!Array.isArray(headers)) return null;
  for (const header of headers) {
    if (!Buffer.isBuffer(header)) continue;
    // 8-bit reference: 00 03 ref total number; 16-bit reference: 08 04 refHi refLo total number.
    if (header[0] === 0x00 && header.length >= 5) {
      return { reference: header[2], total: header[3], number: header[4] };
    }
    if (header[0] === 0x08 && header.length >= 6) {
      return { reference: header.readUInt16BE(2), total: header[4], number: header[5] };
    }
  }
  return null;
}

/** The text of a message from a phone, and its part details if it is one part of several. */
export function readIncoming(pdu: Pdu): { text: string; part: PartInfo | null } {
  const body = pdu.short_message ?? pdu.message_payload;
  if (typeof body === 'string') return { text: body, part: null };
  if (Buffer.isBuffer(body)) return { text: body.toString('latin1'), part: null };
  if (body && typeof body === 'object' && 'message' in body) {
    const { message, udh } = body as { message: unknown; udh?: unknown };
    const text =
      typeof message === 'string'
        ? message
        : Buffer.isBuffer(message)
          ? message.toString('latin1')
          : '';
    return { text, part: partInfo(udh) };
  }
  return { text: '', part: null };
}

/** The SMS centre's message id and final state from a delivery report. */
export function readReceipt(pdu: Pdu): { messageId: string | null; status: string | null } {
  const tlvId = typeof pdu.receipted_message_id === 'string' ? pdu.receipted_message_id : null;
  const { text } = readIncoming(pdu);
  const id = tlvId ?? /id:(\S+)/i.exec(text)?.[1] ?? null;
  const status = /stat:(\w+)/i.exec(text)?.[1]?.toUpperCase() ?? null;
  return { messageId: id, status };
}

/**
 * Puts multi-part messages back together. Parts may arrive in any order; a message whose parts do
 * not all arrive within a few minutes is dropped.
 */
export class PartsJoiner {
  private readonly pending = new Map<string, { parts: string[]; timer: NodeJS.Timeout }>();

  constructor(private readonly waitMs = 3 * 60_000) {}

  /** The whole text once every part is in, otherwise null. */
  add(sender: string, part: PartInfo, text: string): string | null {
    const key = `${sender}:${part.reference}:${part.total}`;
    let entry = this.pending.get(key);
    if (!entry) {
      const timer = setTimeout(() => this.pending.delete(key), this.waitMs);
      timer.unref();
      entry = { parts: new Array<string>(part.total).fill(''), timer };
      this.pending.set(key, entry);
    }
    if (part.number < 1 || part.number > part.total) return null;
    entry.parts[part.number - 1] = text;
    if (entry.parts.some((piece) => piece === '')) return null;
    clearTimeout(entry.timer);
    this.pending.delete(key);
    return entry.parts.join('');
  }

  clear(): void {
    for (const { timer } of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
  }
}
