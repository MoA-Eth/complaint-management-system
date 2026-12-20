import { Socket } from 'node:net';

const CHUNK = 64 * 1024;

/**
 * Scans bytes with a ClamAV daemon (clamd) using its INSTREAM command. Resolves to the name of
 * what it found, or null when the file is clean. Rejects if clamd cannot be reached, times out or
 * answers with an error, so the caller can refuse the upload rather than skip the check.
 */
export function clamdScan(
  host: string,
  port: number,
  bytes: Buffer,
  timeoutMs = 30_000,
): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const answer: Buffer[] = [];
    let settled = false;
    const finish = (error: Error | null, found?: string | null) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (error) reject(error);
      else resolve(found ?? null);
    };

    socket.setTimeout(timeoutMs, () => finish(new Error('ClamAV did not answer in time')));
    socket.on('error', (error) => finish(error));
    socket.on('data', (data: Buffer) => answer.push(data));
    socket.on('end', () => {
      // e.g. "stream: OK", "stream: Eicar-Test-Signature FOUND", "INSTREAM size limit exceeded. ERROR"
      const text = Buffer.concat(answer).toString('utf8').replace(/\0/g, '').trim();
      if (/:\s*OK$/.test(text)) return finish(null, null);
      const found = /:\s*(.+)\s+FOUND$/.exec(text);
      if (found) return finish(null, found[1]);
      finish(new Error(`ClamAV could not scan the file: ${text || 'no answer'}`));
    });

    socket.connect(port, host, () => {
      socket.write('zINSTREAM\0');
      for (let offset = 0; offset < bytes.length; offset += CHUNK) {
        const chunk = bytes.subarray(offset, offset + CHUNK);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunk.length);
        socket.write(size);
        socket.write(chunk);
      }
      socket.write(Buffer.alloc(4)); // a zero-length chunk ends the stream
    });
  });
}
