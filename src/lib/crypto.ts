// Browser-side decryption. Must match scripts/encrypt.mjs.
//   card.enc  "HC2" | salt(16) | iv(12) | AES-256-GCM(ciphertext+tag)
//   p/<id>.enc        iv(12) | AES-256-GCM(ciphertext+tag)
// Key: PBKDF2-SHA256 (600k iterations) -> 64 bytes; the first 32 are the AES key.

import type {CardData} from '../types';

const MAGIC = [0x48, 0x43, 0x32]; // "HC2"
const ITERATIONS = 600_000;

export class BadFormatError extends Error {}

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256'},
    base,
    512,
  );
  return crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['decrypt']);
}

/** Decrypts card.enc. Throws BadFormatError if the file is missing, or a DOMException if the password is wrong. */
export async function unlockCard(buf: ArrayBuffer, password: string): Promise<{card: CardData; key: CryptoKey}> {
  const bytes = new Uint8Array(buf);
  if (bytes.length < 3 + 16 + 12 + 16 || MAGIC.some((m, i) => bytes[i] !== m)) {
    throw new BadFormatError('card.enc missing or malformed');
  }
  const salt = bytes.slice(3, 19);
  const iv = bytes.slice(19, 31);
  const data = bytes.slice(31);
  const key = await deriveAesKey(password, salt);
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, data);
  return {card: JSON.parse(new TextDecoder().decode(plain)) as CardData, key};
}

export async function decryptPhoto(buf: ArrayBuffer, key: CryptoKey): Promise<ArrayBuffer> {
  const bytes = new Uint8Array(buf);
  return crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.slice(0, 12)}, key, bytes.slice(12));
}
