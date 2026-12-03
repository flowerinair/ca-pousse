/**
 * Password-protected sealing (backup file and coin sharing).
 * PBKDF2-SHA256 (310 000 rounds) → AES-GCM 256. Nothing leaves the phone unless the user sends it,
 * and without the password the content is unreadable.
 */
const ITER = 310_000;
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64(s: string): Uint8Array {
  const t = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
  return Uint8Array.from(t, (c) => c.charCodeAt(0));
}

async function key(password: string, salt: Uint8Array, iter: number): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Returns "cp1.<iterations>.<salt>.<iv>.<ciphertext>" (URL-safe). */
export async function seal(data: unknown, password: string, iter = ITER): Promise<string> {
  if (password.length < 6) throw new Error('Mot de passe trop court (6 caractères minimum).');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(password, salt, iter), enc.encode(JSON.stringify(data))));
  return ['cp1', iter, b64(salt), b64(iv), b64(ct)].join('.');
}

export async function unseal<T>(sealed: string, password: string): Promise<T> {
  const [v, iter, salt, iv, ct] = sealed.trim().split('.');
  if (v !== 'cp1' || !ct) throw new Error('Ce n’est pas un fichier Ça Pousse chiffré.');
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) as BufferSource }, await key(password, unb64(salt), Number(iter)), unb64(ct) as BufferSource);
    return JSON.parse(dec.decode(plain)) as T;
  } catch {
    throw new Error('Mot de passe incorrect ou fichier abîmé.');
  }
}

/** A shared coin: only what is needed to go there, no photo, no note unless chosen. */
export interface SharedCoin {
  lat: number;
  lon: number;
  groups: string[];
  note?: string;
  from?: string;
}

/** Link whose secret part (after #) is never sent to any server. */
export function shareLink(appUrl: string, sealed: string): string {
  return `${appUrl.split('#')[0]}#coin=${sealed}`;
}

export function sealedFromLink(href: string): string | null {
  const m = /#coin=([A-Za-z0-9_.-]+)/.exec(href);
  return m ? m[1] : null;
}
