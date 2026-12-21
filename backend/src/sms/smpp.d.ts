// Types for the parts of the "smpp" package (node-smpp, CommonJS, no bundled types) that we use.
declare module 'smpp' {
  import type { EventEmitter } from 'node:events';

  /** A decoded SMPP packet. Fields are the SMPP parameter names, e.g. source_addr. */
  export interface Pdu {
    command: string;
    command_status: number;
    sequence_number: number;
    [field: string]: unknown;
    response(params?: Record<string, unknown>): Pdu;
  }

  export interface Session extends EventEmitter {
    bind_transceiver(params: Record<string, unknown>, callback?: (pdu: Pdu) => void): void;
    submit_sm(params: Record<string, unknown>, callback?: (pdu: Pdu) => void): void;
    deliver_sm(params: Record<string, unknown>, callback?: (pdu: Pdu) => void): void;
    enquire_link(callback?: (pdu: Pdu) => void): void;
    send(pdu: Pdu, callback?: (pdu: Pdu) => void): boolean;
    unbind(callback?: (pdu: Pdu) => void): void;
    close(callback?: () => void): void;
    destroy(callback?: () => void): void;
  }

  export interface Server extends EventEmitter {
    listen(port: number, callback?: () => void): void;
    close(callback?: () => void): void;
  }

  interface ConnectOptions {
    url?: string;
    host?: string;
    port?: number;
    /** Sends enquire_link this often (ms) to keep the link alive. */
    auto_enquire_link_period?: number;
    connectTimeout?: number;
    debug?: boolean;
  }

  interface Smpp {
    connect(options: ConnectOptions, listener?: () => void): Session;
    createServer(options: Record<string, unknown>, listener: (session: Session) => void): Server;
  }

  const smpp: Smpp;
  export default smpp;
}
