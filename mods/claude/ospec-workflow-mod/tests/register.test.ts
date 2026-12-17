import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

// Run with `claude plugin test mods/claude/ospec-workflow-mod`. The e2e of
// scripts/configure/e2e.test.js runs it when the claude CLI is on PATH.

const SESSION = { surface: 'terminal', isInteractive: true, cwd: '/work' } as const

// The world beneath the mod: its manifest, or none, and the variables it sets.
function world(on: On, manifest: string | undefined) {
  const writes: Array<{ name: string; value: string | undefined }> = []
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('fs.read', ($, e) =>
    manifest !== undefined && e.path.endsWith('/.claude-plugin/plugin.json') ? { value: manifest } : { deny: `ENOENT: ${e.path}` })
  on('env.set', ($, e) => {
    writes.push({ name: e.name, value: e.value })
    return { value: {} }
  })
  return writes
}

test('the start marks the session with the version of the manifest', async ($, on) => {
  const writes = world(on, JSON.stringify({ name: 'ospec-workflow-mod', version: '9.8.7' }))
  expect(await $.session.start(SESSION)).toEqual({ cwd: '/work' })
  expect(writes).toEqual([{ name: 'OSPEC_CLAUDE_MOD', value: '9.8.7' }])
})

for (const [name, manifest] of [
  ['no manifest', undefined],
  ['a manifest that is not JSON', '{'],
  ['a manifest without a version', JSON.stringify({ name: 'ospec-workflow-mod' })],
] as const) {
  test(`with ${name} the mark still says the mod is active`, async ($, on) => {
    const writes = world(on, manifest)
    expect(await $.session.start(SESSION)).toEqual({ cwd: '/work' })
    expect(writes).toEqual([{ name: 'OSPEC_CLAUDE_MOD', value: 'unknown' }])
  })
}
