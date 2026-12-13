import { createRemoteJWKSet, jwtVerify } from 'jose'
import { z } from 'zod'
const keys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
const claims = z.object({
  sub: z.string().min(1),
  email: z.string().email().toLowerCase(),
  email_verified: z.literal(true),
  name: z.string().trim().max(120).optional(),
  exp: z.number(),
})
export async function googleIdentity(credential: string, audience: string) {
  const { payload } = await jwtVerify(credential, keys, {
    algorithms: ['RS256'],
    audience,
    issuer: ['accounts.google.com', 'https://accounts.google.com'],
  })
  return claims.parse(payload)
}
