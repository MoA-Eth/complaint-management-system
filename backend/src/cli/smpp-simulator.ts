/**
 * LOCAL TESTING ONLY. A stand-in for the operator's SMS centre, so SMS intake can be tried without
 * the real one. Accepts any bind, prints every reply the app sends (and keeps the last 50), and
 * answers each reply with a delivery report. Refuses to run unless APP_ENV is "dev".
 *
 *   APP_ENV=dev node dist/cli/smpp-simulator.js            # SMPP on 2775, control on 2780
 *
 * Point the app at it (SMPP_HOST, SMPP_PORT=2775, any SMPP_SYSTEM_ID and SMPP_PASSWORD,
 * SMS_SHORT_CODE), then "send an SMS from a phone":
 *
 *   curl -X POST localhost:2780/mo -H 'Content-Type: application/json' \
 *        -d '{"from":"+251911234567","text":"TIP the store keeper asks for money"}'
 *   curl localhost:2780/mt                                  # replies the app sent
 */
import { createServer as createHttpServer } from 'node:http';
import { randomInt } from 'node:crypto';
import smpp, { type Pdu, type Session } from 'smpp';
import { chunkUnits } from '../sms/sms-parts.js';

/** Prints a line for the person running the simulator. */
const say = (line: string) => process.stdout.write(`${line}\n`);

if (process.env['APP_ENV'] !== 'dev') {
  process.stderr.write('The SMPP simulator only runs with APP_ENV=dev.\n');
  process.exit(1);
}

const SMPP_PORT = Number(process.env['SIM_SMPP_PORT'] ?? 2775);
const CONTROL_PORT = Number(process.env['SIM_CONTROL_PORT'] ?? 2780);
const SHORT_CODE = process.env['SMS_SHORT_CODE'] ?? '8000';

const sessions = new Set<Session>();
const sent: { to: string; text: string; parts: number; at: string }[] = [];
/** Parts of a long reply, until the last one arrives. */
const pendingParts = new Map<string, string[]>();
let nextId = 1;

const ucs2 = (text: string) => Buffer.from(text, 'utf16le').swap16();
const fromUcs2 = (bytes: Buffer) => Buffer.from(bytes).swap16().toString('utf16le');

function readText(pdu: Pdu): { text: string; key: string | null; total: number; number: number } {
  const body = pdu.short_message;
  if (Buffer.isBuffer(body)) {
    const hasUdh = typeof pdu.esm_class === 'number' && (pdu.esm_class & 0x40) !== 0;
    const header = hasUdh ? body.subarray(0, body[0] + 1) : null;
    const payload = hasUdh ? body.subarray(body[0] + 1) : body;
    const text = pdu.data_coding === 8 ? fromUcs2(payload) : payload.toString('latin1');
    if (header && header[1] === 0x00) {
      return {
        text,
        key: `${String(pdu.destination_addr)}:${header[3]}`,
        total: header[4],
        number: header[5],
      };
    }
    return { text, key: null, total: 1, number: 1 };
  }
  // The library has already decoded the text and split off the header elements.
  if (!body || typeof body !== 'object') return { text: '', key: null, total: 1, number: 1 };
  const message = 'message' in body ? body.message : undefined;
  const elements =
    'udh' in body && Array.isArray(body.udh)
      ? body.udh.filter((element: unknown) => Buffer.isBuffer(element))
      : [];
  const text =
    typeof message === 'string' ? message : Buffer.isBuffer(message) ? message.toString() : '';
  const concat = elements.find((element) => element[0] === 0x00 && element.length >= 5);
  if (concat) {
    return {
      text,
      key: `${String(pdu.destination_addr)}:${concat[2]}`,
      total: concat[3],
      number: concat[4],
    };
  }
  return { text, key: null, total: 1, number: 1 };
}

const server = smpp.createServer({ debug: false }, (session) => {
  session.on('bind_transceiver', (pdu: Pdu) => {
    // Never print the password.
    say(`[smsc] bind_transceiver from system_id=${String(pdu.system_id)}`);
    session.send(pdu.response());
    sessions.add(session);
  });
  session.on('enquire_link', (pdu: Pdu) => session.send(pdu.response()));
  session.on('unbind', (pdu: Pdu) => {
    session.send(pdu.response());
    session.close();
  });
  session.on('close', () => sessions.delete(session));
  session.on('error', () => sessions.delete(session));
  session.on('deliver_sm_resp', () => undefined);

  session.on('submit_sm', (pdu: Pdu) => {
    const id = `SIM${String(nextId++).padStart(8, '0')}`;
    session.send(pdu.response({ message_id: id }));
    const to = String(pdu.destination_addr);
    const { text, key, total, number } = readText(pdu);
    let whole: string | null = text;
    if (key) {
      const parts = pendingParts.get(key) ?? new Array<string>(total).fill('');
      parts[number - 1] = text;
      pendingParts.set(key, parts);
      whole = parts.every(Boolean) ? parts.join('') : null;
      if (whole !== null) pendingParts.delete(key);
    }
    if (whole !== null) {
      say(`[smsc] reply to ${to} (${total} part${total > 1 ? 's' : ''}): ${whole}`);
      sent.unshift({ to, text: whole, parts: total, at: new Date().toISOString() });
      sent.length = Math.min(sent.length, 50);
    }
    if (pdu.registered_delivery === 1) {
      setTimeout(() => {
        session.deliver_sm({
          source_addr: to,
          destination_addr: SHORT_CODE,
          esm_class: 0x04,
          short_message: `id:${id} sub:001 dlvrd:001 submit date:0000000000 done date:0000000000 stat:DELIVRD err:000 text:`,
          receipted_message_id: id,
          message_state: 2,
        });
      }, 300);
    }
  });
});

/** Sends a message "from a phone" to every bound app, split into parts if long. */
function deliverFromPhone(from: string, text: string): number {
  const chunks = text.length <= 70 ? [text] : chunkUnits(text, 67);
  const reference = randomInt(256);
  for (const session of sessions) {
    chunks.forEach((chunk, index) => {
      const udh =
        chunks.length > 1
          ? Buffer.from([0x05, 0x00, 0x03, reference, chunks.length, index + 1])
          : Buffer.alloc(0);
      session.deliver_sm({
        source_addr: from,
        source_addr_ton: 1,
        source_addr_npi: 1,
        destination_addr: SHORT_CODE,
        esm_class: chunks.length > 1 ? 0x40 : 0,
        data_coding: 8,
        short_message: Buffer.concat([udh, ucs2(chunk)]),
      });
    });
  }
  return sessions.size;
}

server.listen(SMPP_PORT, () => say(`[smsc] SMPP listening on ${SMPP_PORT}`));

createHttpServer((req, res) => {
  const reply = (status: number, body: unknown) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  };
  if (req.method === 'GET' && req.url === '/mt') return reply(200, sent);
  if (req.method === 'POST' && req.url === '/mo') {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      try {
        const parsed: unknown = JSON.parse(raw);
        const from =
          parsed && typeof parsed === 'object' && 'from' in parsed ? parsed.from : undefined;
        const text =
          parsed && typeof parsed === 'object' && 'text' in parsed ? parsed.text : undefined;
        if (typeof from !== 'string' || typeof text !== 'string')
          return reply(400, { error: 'from and text' });
        const apps = deliverFromPhone(from, text);
        return reply(apps ? 202 : 503, { deliveredTo: apps });
      } catch {
        return reply(400, { error: 'JSON body: {"from":"...","text":"..."}' });
      }
    });
    return undefined;
  }
  return reply(404, { error: 'POST /mo or GET /mt' });
}).listen(CONTROL_PORT, () => say(`[smsc] control on http://localhost:${CONTROL_PORT}`));
