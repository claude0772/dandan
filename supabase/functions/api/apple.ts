// Checks a StoreKit 2 signed transaction (the JWS the app gets from Apple after an in-app purchase).
// A JWS is accepted only when:
//   1. its x5c chain is leaf -> intermediate -> root, each certificate signed by the next,
//   2. the root is byte-for-byte Apple Root CA - G3 (fetched from apple.com by the caller),
//   3. the JWS signature (ES256) verifies with the leaf certificate's key.
// The caller then checks bundle id, product id and appAccountToken in the payload.
// The x509 library is passed in so the same code runs in the edge function (Deno, npm:) and in the Node test.

type X509Lib = typeof import('@peculiar/x509');

export interface AppleTransaction {
  transactionId: string;
  originalTransactionId?: string;
  bundleId: string;
  productId: string;
  appAccountToken?: string;
  type?: string;
  environment?: string;
  purchaseDate?: number;
  signedDate?: number;
  revocationDate?: number;
  price?: number;
  currency?: string;
}

const b64urlToBytes = (s: string): Uint8Array => {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const b64ToBytes = (s: string): Uint8Array => b64urlToBytes(s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

/** Throws 'apple_invalid' unless the JWS is a genuine Apple-signed transaction. */
export async function verifyAppleJws(jws: string, rootDer: Uint8Array, x509: X509Lib): Promise<AppleTransaction> {
  const parts = jws.split('.');
  if (parts.length !== 3 || jws.length > 20000) throw new Error('apple_invalid');
  let header: { alg?: string; x5c?: string[] };
  let payload: AppleTransaction;
  try {
    header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
    payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  } catch {
    throw new Error('apple_invalid');
  }
  if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length !== 3) throw new Error('apple_invalid');

  const ders = header.x5c.map(b64ToBytes);
  if (!sameBytes(ders[2], rootDer)) throw new Error('apple_invalid');
  const [leaf, mid, root] = ders.map((d) => new x509.X509Certificate(d));
  // signatureOnly: Apple's own verifier checks validity at the transaction's signed date; an old
  // transaction replayed after a certificate renewal must still be accepted.
  const midOk = await mid.verify({ publicKey: await root.publicKey.export(), signatureOnly: true });
  const leafOk = await leaf.verify({ publicKey: await mid.publicKey.export(), signatureOnly: true });
  if (!midOk || !leafOk) throw new Error('apple_invalid');

  const key = await leaf.publicKey.export({ name: 'ECDSA', namedCurve: 'P-256' }, ['verify']);
  const ok = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`),
  );
  if (!ok) throw new Error('apple_invalid');
  if (typeof payload.transactionId !== 'string' || typeof payload.bundleId !== 'string' || typeof payload.productId !== 'string') throw new Error('apple_invalid');
  return payload;
}
