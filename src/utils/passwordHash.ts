/**
 * Client-side salted SHA-256 password hashing helper using Web Crypto API.
 * Plaintext passwords are never stored in state or localStorage.
 */

export const DEFAULT_PASSWORD = '123456';
export const DEFAULT_ADMIN_PASSWORD = 'admin';

export function getDefaultPasswordForUsername(username?: string): string {
  return username?.trim().toLowerCase() === 'admin'
    ? DEFAULT_ADMIN_PASSWORD
    : DEFAULT_PASSWORD;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPassword(password: string): Promise<{
  passwordHash: string;
  passwordSalt: string;
  passwordUpdatedAt: string;
}> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const passwordSalt = bytesToHex(saltBytes);

  const encoder = new TextEncoder();
  const data = encoder.encode(`${passwordSalt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const passwordHash = bytesToHex(new Uint8Array(digest));

  return {
    passwordHash,
    passwordSalt,
    passwordUpdatedAt: new Date().toISOString(),
  };
}

export function generateTemporaryPassword(length = 8): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const randomBytes = new Uint8Array(length);
  crypto.getRandomValues(randomBytes);
  return Array.from(randomBytes)
    .map((b) => charset[b % charset.length])
    .join('');
}

export async function verifyPassword(
  password: string,
  user: { username?: string; passwordHash?: string; passwordSalt?: string }
): Promise<boolean> {
  if (!user.passwordHash || !user.passwordSalt) {
    return password === getDefaultPasswordForUsername(user.username);
  }
  const encoder = new TextEncoder();
  const data = encoder.encode(`${user.passwordSalt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const candidateHash = bytesToHex(new Uint8Array(digest));
  if (candidateHash.length !== user.passwordHash.length) return false;
  let diff = 0;
  for (let i = 0; i < candidateHash.length; i++) {
    diff |= candidateHash.charCodeAt(i) ^ user.passwordHash.charCodeAt(i);
  }
  return diff === 0;
}
