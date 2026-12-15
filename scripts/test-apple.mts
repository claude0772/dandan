// Checks supabase/functions/api/apple.ts with a made-up certificate chain (root -> intermediate -> leaf),
// built the way Apple builds theirs: ES256 JWS, x5c = [leaf, intermediate, root].
//   npx tsx scripts/test-apple.mts
import * as x509 from '@peculiar/x509';
import { verifyAppleJws } from '../supabase/functions/api/apple.ts';

const alg = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } as const;
const b64url = (b: Uint8Array | ArrayBuffer) => Buffer.from(b instanceof ArrayBuffer ? new Uint8Array(b) : b).toString('base64url');

async function cert(subject: string, issuer: string, keys: CryptoKeyPair, signer: CryptoKey, ca: boolean) {
  return x509.X509CertificateGenerator.create({
    serialNumber: String(Math.floor(Math.random() * 1e9)),
    subject: `CN=${subject}`,
    issuer: `CN=${issuer}`,
    notBefore: new Date('2020-01-01'),
    notAfter: new Date('2040-01-01'),
    signingAlgorithm: alg,
    publicKey: keys.publicKey,
    signingKey: signer,
    extensions: ca ? [new x509.BasicConstraintsExtension(true, undefined, true)] : [],
  });
}
const gen = () => crypto.subtle.generateKey(alg, true, ['sign', 'verify']) as Promise<CryptoKeyPair>;
const rootK = await gen(), midK = await gen(), leafK = await gen(), otherK = await gen();
const root = await cert('Test Root', 'Test Root', rootK, rootK.privateKey, true);
const mid = await cert('Test Mid', 'Test Root', midK, rootK.privateKey, true);
const leaf = await cert('Test Leaf', 'Test Mid', leafK, midK.privateKey, false);
const fakeMid = await cert('Test Mid', 'Test Root', midK, otherK.privateKey, true);
const rootDer = new Uint8Array(root.rawData);

async function jws(payload: object, signer = leafK.privateKey, chain = [leaf, mid, root]) {
  const h = b64url(new TextEncoder().encode(JSON.stringify({ alg: 'ES256', x5c: chain.map((c) => Buffer.from(c.rawData).toString('base64')) })));
  const p = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(sig)}`;
}
const tx = { transactionId: '2000000123', bundleId: 'com.inventharbor.dandan', productId: 'com.inventharbor.dandan.ticket', appAccountToken: '3f2a6c1e-8b9d-4e5f-a1b2-c3d4e5f60718', environment: 'Sandbox', price: 29990, currency: 'USD' };

let fails = 0;
async function expect(name: string, f: () => Promise<unknown>, ok: boolean) {
  try {
    const r = await f();
    console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : `(accepted: ${JSON.stringify(r)})`);
    if (!ok) fails++;
  } catch (e) {
    console.log(ok ? 'FAIL' : 'ok  ', name, `(${(e as Error).message})`);
    if (ok) fails++;
  }
}
await expect('genuine chain and signature', async () => {
  const r = await verifyAppleJws(await jws(tx), rootDer, x509);
  if (r.transactionId !== tx.transactionId || r.appAccountToken !== tx.appAccountToken) throw new Error('payload changed');
  return r;
}, true);
const good = await jws(tx);
const [h, , s] = good.split('.');
await expect('payload edited after signing', () => verifyAppleJws(`${h}.${b64url(new TextEncoder().encode(JSON.stringify({ ...tx, productId: 'x' })))}.${s}`, rootDer, x509), false);
await expect('signed by a key that is not the leaf', async () => verifyAppleJws(await jws(tx, otherK.privateKey), rootDer, x509), false);
await expect('intermediate not signed by the root', async () => verifyAppleJws(await jws(tx, leafK.privateKey, [leaf, fakeMid, root]), rootDer, x509), false);
const otherRoot = await cert('Other Root', 'Other Root', otherK, otherK.privateKey, true);
await expect('root is not the pinned root', async () => verifyAppleJws(await jws(tx), new Uint8Array(otherRoot.rawData), x509), false);
await expect('only two certificates', async () => verifyAppleJws(await jws(tx, leafK.privateKey, [leaf, root]), rootDer, x509), false);
await expect('not a JWS', () => verifyAppleJws('abc', rootDer, x509), false);
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
