import express from 'express'
import { get, head, put, BlobNotFoundError, BlobPreconditionFailedError } from '@vercel/blob'
import { cloud } from '../server/cloud.ts'

const app = express()
app.disable('x-powered-by')
const key =
  process.env.VERCEL_ENV === 'production' ? 'production/encore.sqlite' : 'preview/encore.sqlite'
app.use((req, res, next) => {
  const path = req.query.route
  if (typeof path === 'string') {
    const url = new URL(req.url, 'http://localhost')
    url.searchParams.delete('route')
    req.url = '/api/' + path + url.search
  }
  res.set('Cache-Control', 'no-store')
  next()
})
app.get('/api/health', async (_req, res) => {
  try {
    const snapshot = await get(key, { access: 'private', useCache: false })
    await snapshot?.stream?.cancel()
    res.json({ ok: true })
  } catch {
    res.status(503).json({ ok: false })
  }
})
app.use(
  cloud({
    async read() {
      // Use the control-plane ETag for conditional writes, before downloading any data.
      // A concurrent change after head() will fail the precondition rather than overwrite it.
      const metadata = await head(key).catch((error) => {
        if (error instanceof BlobNotFoundError) return null
        throw error
      })
      if (!metadata) return null
      if (!metadata.etag) throw Error('Missing version')
      const snapshot = await get(key, { access: 'private', useCache: false })
      if (!snapshot) throw Error('Snapshot unavailable')
      if (!snapshot.stream || !snapshot.blob.etag) throw Error('Incomplete snapshot')
      return {
        etag: metadata.etag,
        bytes: Buffer.from(await new Response(snapshot.stream).arrayBuffer()),
      }
    },
    async write(bytes, etag) {
      try {
        await put(key, bytes, {
          access: 'private',
          addRandomSuffix: false,
          allowOverwrite: !!etag,
          ifMatch: etag,
          contentType: 'application/octet-stream',
        })
      } catch (error) {
        if (error instanceof BlobPreconditionFailedError)
          throw Object.assign(error, { status: 409 })
        throw error
      }
    },
  }),
)
export default app
