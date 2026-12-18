/**
 * The y-websocket wire format: every binary message starts with a varint type.
 * Type 0 carries a y-protocols sync message, type 1 an awareness update.
 */
import * as decoding from 'lib0/decoding';
import * as encoding from 'lib0/encoding';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as syncProtocol from 'y-protocols/sync';
import type * as Y from 'yjs';

export const MESSAGE_SYNC = 0;
export const MESSAGE_AWARENESS = 1;

/** Custom WebSocket close codes shared between server and web client. */
export const CLOSE_UNAUTHORIZED = 4401;
export const CLOSE_NOT_FOUND = 4404;
export const CLOSE_ROOM_FULL = 4413;

export function encodeSyncStep1(doc: Y.Doc): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeSyncStep1(encoder, doc);
  return encoding.toUint8Array(encoder);
}

export function encodeUpdate(update: Uint8Array): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_SYNC);
  syncProtocol.writeUpdate(encoder, update);
  return encoding.toUint8Array(encoder);
}

export function encodeAwareness(
  awareness: awarenessProtocol.Awareness,
  clients: number[],
): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, MESSAGE_AWARENESS);
  encoding.writeVarUint8Array(encoder, awarenessProtocol.encodeAwarenessUpdate(awareness, clients));
  return encoding.toUint8Array(encoder);
}

/**
 * Handles one client message. Returns a reply to send back, or null.
 * `origin` becomes the Yjs transaction origin, so the room can tell who made a change.
 */
export function handleMessage(
  data: Uint8Array,
  doc: Y.Doc,
  awareness: awarenessProtocol.Awareness,
  origin: unknown,
): Uint8Array | null {
  const decoder = decoding.createDecoder(data);
  const type = decoding.readVarUint(decoder);
  switch (type) {
    case MESSAGE_SYNC: {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MESSAGE_SYNC);
      syncProtocol.readSyncMessage(decoder, encoder, doc, origin);
      // Only sync step 1 produces a reply (step 2); updates produce nothing.
      return encoding.length(encoder) > 1 ? encoding.toUint8Array(encoder) : null;
    }
    case MESSAGE_AWARENESS:
      awarenessProtocol.applyAwarenessUpdate(
        awareness,
        decoding.readVarUint8Array(decoder),
        origin,
      );
      return null;
    default:
      throw new Error(`Unknown message type ${type}`);
  }
}

/** One entry of an awareness update: a client's presence state (null when it left). */
export interface AwarenessEntry {
  clientId: number;
  clock: number;
  state: Record<string, unknown> | null;
}

/** Maximum awareness entries allowed in one client frame (DoS cap). */
export const MAX_AWARENESS_ENTRIES = 16;

/** Decodes an awareness update (the y-protocols format). Throws on malformed input. */
export function decodeAwarenessUpdate(update: Uint8Array): AwarenessEntry[] {
  const decoder = decoding.createDecoder(update);
  const count = decoding.readVarUint(decoder);
  if (count > MAX_AWARENESS_ENTRIES) {
    throw new Error(`Too many awareness entries (${count})`);
  }
  const entries: AwarenessEntry[] = [];
  for (let i = 0; i < count; i++) {
    const clientId = decoding.readVarUint(decoder);
    const clock = decoding.readVarUint(decoder);
    const state = JSON.parse(decoding.readVarString(decoder)) as unknown;
    if (state !== null && (typeof state !== 'object' || Array.isArray(state))) {
      throw new Error('Awareness state must be an object or null');
    }
    entries.push({ clientId, clock, state: state as Record<string, unknown> | null });
  }
  return entries;
}

export function encodeAwarenessEntries(entries: AwarenessEntry[]): Uint8Array {
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, entries.length);
  for (const e of entries) {
    encoding.writeVarUint(encoder, e.clientId);
    encoding.writeVarUint(encoder, e.clock);
    encoding.writeVarString(encoder, JSON.stringify(e.state));
  }
  return encoding.toUint8Array(encoder);
}

/** Sync message subtypes (y-protocols/sync). */
export const SYNC_STEP_1 = 0;

/** True if the message is a sync step 1 request (client asking for missing state). */
export function isSyncStep1(data: Uint8Array): boolean {
  return data[0] === MESSAGE_SYNC && data.length > 1 && data[1] === SYNC_STEP_1;
}

/**
 * True if the message carries document content: sync step 2 or an update.
 * Both subtypes are below 128, so they fit in the second byte.
 */
export function carriesDocUpdate(data: Uint8Array): boolean {
  return data[0] === MESSAGE_SYNC && data.length > 1 && data[1] !== SYNC_STEP_1;
}
