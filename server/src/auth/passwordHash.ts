import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SALT_BYTES = 16;

const DUMMY_STORED_HASH = `scrypt:${'00'.repeat(SALT_BYTES)}:${'00'.repeat(SCRYPT_KEYLEN)}`;

function deriveScryptKey(plain: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      plain,
      salt,
      SCRYPT_KEYLEN,
      { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derivedKey);
      }
    );
  });
}

/**
 * Erzeugt einen speicherharten scrypt-Passwort-Hash im Format `scrypt:<saltHex>:<hashHex>`.
 */
export async function hashPassword(plain: string): Promise<string> {
  if (typeof plain !== 'string' || plain.length === 0) {
    throw new Error('Passwort darf nicht leer sein.');
  }
  const salt = crypto.randomBytes(SALT_BYTES);
  const derivedKey = await deriveScryptKey(plain, salt);
  return `scrypt:${salt.toString('hex')}:${derivedKey.toString('hex')}`;
}

/**
 * Vergleicht ein Klartextpasswort zeitkonstant gegen einen gespeicherten `scrypt:<saltHex>:<hashHex>`-Hash.
 */
export async function verifyPassword(plain: string, storedHash: string): Promise<boolean> {
  if (typeof plain !== 'string' || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }

  const [, saltHex, hashHex] = parts;
  if (
    !/^[0-9a-f]{32}$/i.test(saltHex) ||
    !/^[0-9a-f]{128}$/i.test(hashHex)
  ) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  if (salt.length !== SALT_BYTES || expected.length !== SCRYPT_KEYLEN) {
    return false;
  }

  const derivedKey = await deriveScryptKey(plain, salt);
  if (derivedKey.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(derivedKey, expected);
}

/**
 * Führt eine identische scrypt-Berechnung für unbekannte E-Mail-Adressen aus,
 * um Timing-basierte Account-Enumeration beim Login zu verhindern.
 */
export async function verifyDummyPassword(plain: string): Promise<void> {
  const input = typeof plain === 'string' && plain.length > 0 ? plain : 'dummy-password';
  await verifyPassword(input, DUMMY_STORED_HASH);
}
