// Browser-side decryption of public/card.enc. Must match scripts/encrypt.mjs.
// Format "HC1": magic(3) | salt(16) | iv(12) | AES-256-GCM ciphertext+tag

export type CardData = {
  year: string;
  message: string;
  family: string;
  members: string;
  photos: string[]; // data: URIs
};

const MAGIC = [0x48, 0x43, 0x31]; // "HC1"
const ITERATIONS = 600_000;

export class BadFormatError extends Error {}

export async function decryptCard(buf: ArrayBuffer, password: string): Promise<CardData> {
  const bytes = new Uint8Array(buf);
  if (bytes.length < 3 + 16 + 12 + 16 || MAGIC.some((m, i) => bytes[i] !== m)) {
    throw new BadFormatError('card.enc missing or malformed');
  }
  const salt = bytes.slice(3, 19);
  const iv = bytes.slice(19, 31);
  const data = bytes.slice(31);

  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, [
    'deriveKey',
  ]);
  const key = await crypto.subtle.deriveKey(
    {name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256'},
    base,
    {name: 'AES-GCM', length: 256},
    false,
    ['decrypt'],
  );
  // Throws (OperationError) if the password is wrong.
  const plain = await crypto.subtle.decrypt({name: 'AES-GCM', iv}, key, data);
  return JSON.parse(new TextDecoder().decode(plain)) as CardData;
}
