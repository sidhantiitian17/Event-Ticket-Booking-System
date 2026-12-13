import { test } from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair, SignJWT, createLocalJWKSet, exportJWK } from 'jose'
import { googleIdentity } from '../server/google.ts'

test('verify signed identity against trusted keys, issuer, audience, expiry and verified email', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const keys = createLocalJWKSet({ keys: [await exportJWK(publicKey)] })
  const valid = {
    iss: 'https://accounts.google.com',
    aud: 'client',
    sub: 'stable-id',
    exp: Math.floor(Date.now() / 1000) + 300,
    email: 'Buyer@example.org',
    email_verified: true,
  }
  async function verify(changes: Record<string, unknown>, key = privateKey) {
    const token = await new SignJWT({ ...valid, ...changes })
      .setProtectedHeader({ alg: 'RS256' })
      .sign(key)
    return googleIdentity(token, 'client', keys)
  }
  assert.equal((await verify({})).email, 'buyer@example.org')
  for (const invalid of [
    { iss: 'elsewhere' },
    { aud: 'another-app' },
    { exp: 1 },
    { email_verified: false },
    { sub: '' },
  ])
    await assert.rejects(verify(invalid))
  await assert.rejects(verify({}, (await generateKeyPair('RS256')).privateKey))
})
