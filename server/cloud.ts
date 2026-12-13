import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import type { RequestHandler } from 'express'
import { createApp } from './app.ts'
import { seedEvents } from './seed.ts'

export type Store = {
  read(): Promise<{ bytes: Buffer; etag: string } | null>
  write(bytes: Buffer, etag?: string): Promise<void>
}
export function cloud(store: Store): RequestHandler {
  return async (req, res) => {
    const dir = mkdtempSync(join(tmpdir(), 'encore-'))
    const dbPath = join(dir, 'data.db')
    let release: (() => void) | undefined
    function cleanup() {
      release?.()
      release = undefined
      rmSync(dir, { recursive: true, force: true })
    }
    try {
      const previous = await store.read()
      if (previous) writeFileSync(dbPath, previous.bytes, { mode: 0o600 })
      const { app, save, close } = createApp({
        dbPath,
        adminEmail: previous ? undefined : process.env.ADMIN_EMAIL,
        adminPassword: previous ? undefined : process.env.ADMIN_PASSWORD,
        persist: async () => {
          // Closing checkpoints the WAL before the compare-and-swap.
          close()
          release = undefined
          await store.write(readFileSync(dbPath), previous?.etag)
        },
      })
      release = close
      if (!previous) seedEvents(save)
      res.once('close', cleanup)
      app(req, res)
    } catch {
      cleanup()
      res.status(503).json({ error: 'Storage unavailable. Please retry.' })
    }
  }
}
