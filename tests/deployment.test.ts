import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

test('deployment stops on failed API, build or Chromium verification', () => {
  const { buildCommand } = JSON.parse(readFileSync('vercel.json', 'utf8'))
  const stages = ['test', 'run build', 'run verify:browser']
  // Substitute npm so this test can exercise the actual shell chain without recursively running itself.
  for (const failure of [...stages, 'none']) {
    const result = spawnSync(
      'sh',
      [
        '-c',
        `npm() { echo "$*"; [ "$*" != "$FAIL" ]; }
${buildCommand}`,
      ],
      { encoding: 'utf8', env: { FAIL: failure } },
    )
    assert.deepEqual(
      result.stdout.trim().split('\n'),
      failure === 'none' ? stages : stages.slice(0, stages.indexOf(failure) + 1),
    )
    assert.equal(result.status, failure === 'none' ? 0 : 1)
  }
})
