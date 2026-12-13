import { once } from 'node:events'
import { performance } from 'node:perf_hooks'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../server/app.ts'
import { seedEvents } from '../server/seed.ts'

// A disposable loopback workload. Never target a deployed service.
const directory = mkdtempSync(join(tmpdir(), 'encore-bench-'))
const { app, save, close } = createApp({ dbPath: join(directory, 'bench.db') })
const server = app.listen(0, '127.0.0.1')
try {
  seedEvents(save)
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw Error('Expected TCP listener')
  const base = 'http://127.0.0.1:' + address.port + '/api/'
  const signup = await fetch(base + 'auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'benchmark@example.org', password: crypto.randomUUID() }),
  })
  const headers = { Authorization: 'Bearer ' + (await signup.json()).token }
  async function search() {
    const start = performance.now()
    const response = await fetch(base + 'events/search?q=music', { headers })
    if (!response.ok || (await response.json()).length !== 2)
      throw Error('Unexpected search result')
    return performance.now() - start
  }
  for (let i = 0; i < 20; i++) await search()
  for (const concurrency of [1, 8, 24]) {
    const samples: number[] = []
    const before = process.cpuUsage()
    const start = performance.now()
    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        for (let i = 0; i < 240 / concurrency; i++) samples.push(await search())
      }),
    )
    const elapsed = performance.now() - start
    const cpu = process.cpuUsage(before)
    samples.sort((a, b) => a - b)
    console.log({
      concurrency,
      rps: Math.round((samples.length * 1000) / elapsed),
      p50ms: samples[119].toFixed(2),
      p95ms: samples[227].toFixed(2),
      cpuMs: Math.round((cpu.user + cpu.system) / 1000),
    })
  }
} finally {
  server.close()
  close()
  rmSync(directory, { recursive: true, force: true })
}
