import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

// Run with `claude plugin test mods/claude/ospec-workflow-mod`. The e2e of
// scripts/configure/e2e.test.js runs it when the claude CLI is on PATH.

const PLUGIN = 'ospec-workflow-mod'
const SESSION = { surface: 'terminal', isInteractive: true, cwd: '/work' } as const
const SURFACES = ['terminal', 'desktop', 'vscode'] as const
const BAND = {
  plugin: PLUGIN,
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 },
    view: {},
  },
} as const
const TURN = { answer: 'done', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as const

type Status = string | { deny: string }

// One change of `ospec status --json`, open unless said otherwise.
function change(id: string, fields: Record<string, unknown> = {}) {
  return { change: id, status: 'open', kind: 'feature', ...fields }
}

function status(...changes: object[]): string {
  return JSON.stringify(changes.length > 0 ? { ok: true, command: 'status', changes } : { ok: true, command: 'status' })
}

// The world beneath the mod: its manifest, or none, the status ospec answers,
// the variables it sets, the commands it runs and the notices it gives.
function world(on: On, options: { manifest?: string; isSent?: boolean | 'deny' } = {}) {
  const seen = {
    writes: [] as Array<{ name: string; value: string | undefined }>,
    runs: [] as Array<{ argv: readonly string[]; timeoutMs: number | undefined }>,
    notified: [] as string[],
    toasts: [] as string[],
    status: status() as Status,
    isOnPath: true,
  }
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('fs.read', ($, e) =>
    options.manifest !== undefined && e.path.endsWith('/.claude-plugin/plugin.json') ? { value: options.manifest } : { deny: `ENOENT: ${e.path}` })
  on('env.set', ($, e) => {
    seen.writes.push({ name: e.name, value: e.value })
    return { value: {} }
  })
  on('process.run', ($, e) => {
    seen.runs.push({ argv: e.argv, timeoutMs: e.init?.timeoutMs })
    if (e.argv[0] === 'ospec' && !seen.isOnPath) return { deny: 'ENOENT: Executable not found in $PATH: "ospec"' }
    const answer = seen.status
    if (typeof answer !== 'string') return answer
    return { value: { exitCode: 0, stdout: answer, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('ui.notify', ($, e) => {
    if (options.isSent === 'deny') return { deny: 'refused' }
    seen.notified.push(e.text)
    return { value: options.isSent === false ? { isSent: false, reason: 'no-surface' } : { isSent: true, channel: 'kitty' } }
  })
  on('ui.toast', ($, e) => {
    seen.toasts.push(e.text)
    return { value: undefined }
  })
  on('tool.call', () => ({ result: { stdout: 'ran', stderr: '', interrupted: false } }))
  on('turn.complete', () => ({ text: 'done' }))
  return seen
}

// The rows the band draws on a surface, or none.
async function band($: Engine, surface: (typeof SURFACES)[number]) {
  const ui = await $.ui.mount({ ...BAND, surface })
  const rows = (await ui.findAll({ type: 'Text' })).map(found => found.text)
  await ui.unmount()
  return rows
}

test('the start marks the session with the version of the manifest', async ($, on) => {
  const seen = world(on, { manifest: JSON.stringify({ name: PLUGIN, version: '9.8.7' }) })
  expect(await $.session.start(SESSION)).toEqual({ cwd: '/work' })
  expect(seen.writes).toEqual([{ name: 'OSPEC_CLAUDE_MOD', value: '9.8.7' }])
})

for (const [name, manifest] of [
  ['no manifest', undefined],
  ['a manifest that is not JSON', '{'],
  ['a manifest without a version', JSON.stringify({ name: PLUGIN })],
] as const) {
  test(`with ${name} the mark still says the mod is active`, async ($, on) => {
    const seen = world(on, { manifest })
    expect(await $.session.start(SESSION)).toEqual({ cwd: '/work' })
    expect(seen.writes).toEqual([{ name: 'OSPEC_CLAUDE_MOD', value: 'unknown' }])
  })
}

test('the band draws one row per open change, by id, on every surface', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  seen.status = status(
    change('b-change', { risk: { level: 'standard', source: 'kind' } }),
    change('a-change', {
      risk: { level: 'high', source: 'signal' },
      obligations: { pending: ['trust-review', 'checks-pass'], satisfied: ['repro-test'] },
      open_gates: ['user-decision'],
      failing_checks: ['lint', 'test'],
    }),
    change('c-closed', { status: 'closed' }),
    change('d-vague', { kind: null, open_gates: ['ambiguous-intent'] }),
  )
  await $.session.start(SESSION)
  await clock.settle()
  expect(seen.runs).toEqual([{ argv: ['ospec', 'status', '--json'], timeoutMs: 10_000 }])
  for (const surface of SURFACES) {
    expect(await band($, surface)).toEqual([
      'ospec · a-change · risk high · pending trust-review, checks-pass · gate user-decision · failing lint, test',
      'ospec · b-change · risk standard',
      'ospec · d-vague · gate ambiguous-intent',
    ])
  }
})

test('past three open changes the band says how many more there are', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  seen.status = status(...['e', 'd', 'c', 'b', 'a'].map(id => change(`${id}-change`)))
  await $.session.start(SESSION)
  await clock.settle()
  expect(await band($, 'terminal')).toEqual(['ospec · a-change', 'ospec · b-change', 'ospec · c-change', '+2 more'])
})

test('without an open change the band draws nothing', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  expect(seen.runs.length).toBe(1)
  for (const surface of SURFACES) expect(await band($, surface)).toEqual([])
  seen.status = status(change('a-change', { status: 'closed' }))
  await $.tool.call({ tool: 'Bash', command: 'ospec close --change a-change' })
  await clock.settle()
  expect(await band($, 'terminal')).toEqual([])
})

test('a Bash call that runs the CLI reads the status again and keeps its result', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  seen.status = status(change('a-change', { obligations: { pending: ['checks-pass'] } }))

  for (const command of ['ls ospec-workflow-mod', 'node --test scripts/ospec.lifecycle.test.js', 'echo ospec-workflow']) {
    expect(await $.tool.call({ tool: 'Bash', command })).toEqual({ result: { stdout: 'ran', stderr: '', interrupted: false } })
  }
  await clock.settle()
  expect(seen.runs.length).toBe(1)
  expect(await band($, 'terminal')).toEqual([])

  const commands = [
    'ospec check --change a-change',
    'cd /work && /home/me/.claude/plugins/ospec-workflow/bin/ospec next --json',
    'node scripts/ospec.js status',
    'bin\\ospec.cmd record gate',
  ]
  for (const [index, command] of commands.entries()) {
    const agentId = index % 2 === 1 ? { agentId: 'a1' } : {}
    expect(await $.tool.call({ tool: 'Bash', command, ...agentId })).toEqual({ result: { stdout: 'ran', stderr: '', interrupted: false } })
    await clock.settle()
    expect(seen.runs.length).toBe(index + 2)
  }
  expect(await band($, 'terminal')).toEqual(['ospec · a-change · pending checks-pass'])
})

test('the end of a turn reads the status again, for the commands the mod does not see', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  seen.status = status(change('a-change'))
  expect(await $.turn.complete(TURN)).toEqual({ text: 'done' })
  await clock.settle()
  expect(seen.runs.length).toBe(2)
  expect(await band($, 'terminal')).toEqual(['ospec · a-change'])
})

test('a gate that opens and a check that starts failing give one notice each', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  // What the first read finds open or failing is the base: the band shows it.
  seen.status = status(change('a-change', { open_gates: ['open-facts'], failing_checks: ['lint'] }))
  await $.session.start(SESSION)
  await clock.settle()
  expect(seen.notified).toEqual([])

  const read = async (next: string) => {
    seen.status = next
    await $.turn.complete(TURN)
    await clock.settle()
  }
  await read(status(change('a-change', { open_gates: ['open-facts', 'user-decision'], failing_checks: ['lint', 'test'] }), change('b-change', { open_gates: ['open-facts'] })))
  expect(seen.notified).toEqual([
    'ospec: gate user-decision open on a-change',
    'ospec: check test failed on a-change',
    'ospec: gate open-facts open on b-change',
  ])
  // Still open or failing: nothing new.
  await read(status(change('a-change', { open_gates: ['open-facts', 'user-decision'], failing_checks: ['lint', 'test'] }), change('b-change', { open_gates: ['open-facts'] })))
  expect(seen.notified.length).toBe(3)
  // A status that cannot be read changes nothing of what is known.
  await read('ospec: not JSON')
  await read(status(change('a-change', { open_gates: ['open-facts', 'user-decision'], failing_checks: ['lint', 'test'] }), change('b-change', { open_gates: ['open-facts'] })))
  expect(seen.notified.length).toBe(3)
  // Resolved and opened again, passing and failing again: a notice each time.
  await read(status(change('a-change', { open_gates: ['open-facts'], failing_checks: ['lint'] })))
  await read(status(change('a-change', { open_gates: ['open-facts', 'user-decision'], failing_checks: ['lint', 'test'] })))
  expect(seen.notified.slice(3)).toEqual(['ospec: gate user-decision open on a-change', 'ospec: check test failed on a-change'])
  expect(seen.toasts).toEqual([])
})

test('a read gives up to four notices, and past four three and one with the count of the rest', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  const read = async (failing: string[]) => {
    seen.status = status(change('a-change', { failing_checks: failing }))
    await $.turn.complete(TURN)
    await clock.settle()
  }
  const checks = ['c1', 'c2', 'c3', 'c4', 'c5']
  await read(checks.slice(0, 4))
  expect(seen.notified).toEqual(checks.slice(0, 4).map(check => `ospec: check ${check} failed on a-change`))
  await read([])
  await read(checks)
  expect(seen.notified.slice(4)).toEqual([
    'ospec: check c1 failed on a-change',
    'ospec: check c2 failed on a-change',
    'ospec: check c3 failed on a-change',
    'ospec: 2 more gates opened or checks failed',
  ])
})

test('past four notices a read gives three and one more with the count', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  const failing = Array.from({ length: 1000 }, (_, index) => `check-${String(index).padStart(4, '0')}`)
  seen.status = status(change('a-change', { open_gates: ['user-decision'], failing_checks: failing }))
  await $.turn.complete(TURN)
  await clock.settle()
  expect(seen.notified).toEqual([
    'ospec: gate user-decision open on a-change',
    'ospec: check check-0000 failed on a-change',
    'ospec: check check-0001 failed on a-change',
    'ospec: 998 more gates opened or checks failed',
  ])
  expect(await band($, 'terminal')).toEqual([`ospec · a-change · gate user-decision · failing ${failing.join(', ')}`])
})

for (const isSent of [false, 'deny'] as const) {
  test(`a notice no notification carries (${isSent === false ? 'not sent' : 'refused'}) is a toast`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on, { isSent })
    await $.session.start(SESSION)
    await clock.settle()
    seen.status = status(change('a-change', { open_gates: ['user-decision'] }))
    await $.turn.complete(TURN)
    await clock.settle()
    expect(seen.toasts).toEqual(['ospec: gate user-decision open on a-change'])
  })
}

for (const [name, answer] of [
  ['no ospec on the PATH', { deny: 'ENOENT: Executable not found in $PATH: "ospec"' }],
  ['an ospec slower than the limit', { deny: 'timed out after 10000 ms' }],
  ['an output that is not JSON', 'Usage: ospec <command>'],
  ['a status that is not ok', JSON.stringify({ ok: false, error: { code: 'invalid-state' } })],
  ['changes that are not a list', JSON.stringify({ ok: true, changes: 'a-change' })],
] as const) {
  test(`with ${name} the band is empty and the result of the call is the same`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    seen.status = status(change('a-change'))
    await $.session.start(SESSION)
    await clock.settle()
    expect(await band($, 'terminal')).toEqual(['ospec · a-change'])

    seen.status = answer
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual({ result: { stdout: 'ran', stderr: '', interrupted: false } })
    await clock.settle()
    expect(await band($, 'terminal')).toEqual([])
    expect(seen.notified).toEqual([])
  })
}

type Plugins = Array<{ name: string; scope: string; state: 'enabled' | 'disabled' | 'failed' }> | undefined
const LOADED: Plugins = [
  { name: 'ospec-workflow-mod', scope: 'user', state: 'enabled' },
  { name: 'ospec-workflow', scope: 'user', state: 'enabled' },
]

// The session's state as the engine keeps it, seeded with the folder of the
// ospec-workflow plugin that the mod's plugin.register hook keeps when that
// plugin loads, and with the plugins the engine lists as loaded (its own
// value `plugins`), or a refusal to read them; claude plugin test raises no
// plugin.register.
function stateWith(on: On, root: string) {
  const engine: { plugins: Plugins | { deny: string } } = { plugins: LOADED }
  const values = new Map<string, unknown>([['root', root]])
  let version = 0
  on('state.get', ($, e) => {
    if (e.plugin !== 'engine') return { value: { value: e.plugin === PLUGIN ? values.get(e.key) : undefined, version } }
    const { plugins } = engine
    if (plugins && 'deny' in plugins) return plugins
    return { value: { value: e.key === 'plugins' ? plugins : undefined, version: 1 } }
  })
  on('state.set', ($, e) => {
    values.set(e.key, e.value)
    version += 1
    return { value: { isSet: true, version } }
  })
  return engine
}

test('without ospec on the PATH the band reads the status from the ospec-workflow plugin', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  stateWith(on, '/plugins/ospec-workflow/2.212.0')
  seen.isOnPath = false
  seen.status = status(change('a-change'))
  await $.session.start(SESSION)
  await clock.settle()
  expect(seen.runs.map(run => run.argv)).toEqual([
    ['ospec', 'status', '--json'],
    ['node', '/plugins/ospec-workflow/2.212.0/scripts/ospec.js', 'status', '--json'],
  ])
  expect(seen.runs.every(run => run.timeoutMs === 10_000)).toBe(true)
  expect(await band($, 'terminal')).toEqual(['ospec · a-change'])

  // The ospec of the PATH comes first while it runs.
  seen.isOnPath = true
  await $.turn.complete(TURN)
  await clock.settle()
  expect(seen.runs.slice(2).map(run => run.argv)).toEqual([['ospec', 'status', '--json']])
})

// A judge above the mod that refuses ospec-workflow at a reload without
// calling next(e) leaves the folder kept before: the engine's list of plugins
// is what says whether the plugin is still loaded.
for (const [name, plugins] of [
  ['no list of plugins', undefined],
  ['a list without ospec-workflow', [{ name: 'ospec-workflow-mod', scope: 'user', state: 'enabled' }]],
  ['ospec-workflow disabled', [{ name: 'ospec-workflow', scope: 'user', state: 'disabled' }]],
  ['ospec-workflow on with an error', [{ name: 'ospec-workflow', scope: 'user', state: 'failed' }]],
  ['a refused read of the plugins', { deny: 'refused by a mod above' }],
] as const) {
  test(`with ${name} the band does not run the ospec-workflow plugin, and runs it again once it is loaded`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    const engine = stateWith(on, '/plugins/ospec-workflow/2.212.0')
    seen.isOnPath = false
    seen.status = status(change('a-change'))
    const plugin = ['node', '/plugins/ospec-workflow/2.212.0/scripts/ospec.js', 'status', '--json']
    const path = ['ospec', 'status', '--json']
    await $.session.start(SESSION)
    await clock.settle()
    expect(seen.runs.map(run => run.argv)).toEqual([path, plugin])
    expect(await band($, 'terminal')).toEqual(['ospec · a-change'])

    engine.plugins = plugins as Plugins | { deny: string }
    await $.turn.complete(TURN)
    await clock.settle()
    expect(seen.runs.slice(2).map(run => run.argv)).toEqual([path])
    expect(await band($, 'terminal')).toEqual([])

    // The folder kept is still there for a plugin the engine lists again.
    engine.plugins = LOADED
    await $.turn.complete(TURN)
    await clock.settle()
    expect(seen.runs.slice(3).map(run => run.argv)).toEqual([path, plugin])
    expect(await band($, 'terminal')).toEqual(['ospec · a-change'])
  })
}

test('a text that is not an id reaches neither the band nor a notice', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  const escape = '\u001b]52;c;eA==\u0007'
  seen.status = status(
    change('a-change', {
      risk: { level: `high${escape}` },
      obligations: { pending: ['checks-pass', `x\u009b2J`] },
      open_gates: ['user-decision', `gate\nline`],
      failing_checks: ['lint', escape, 'a\nb', 'del\u007f', 'rtl\u202e', 'zero\u200bwidth', 'line\u2028break'],
    }),
    change(`b-change${escape}`),
  )
  await $.turn.complete(TURN)
  await clock.settle()
  expect(await band($, 'terminal')).toEqual(['ospec · a-change · pending checks-pass · gate user-decision · failing lint'])
  expect(seen.notified).toEqual(['ospec: gate user-decision open on a-change', 'ospec: check lint failed on a-change'])
})

test('the band yields to a survey', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  seen.status = status(change('a-change'))
  await $.session.start(SESSION)
  await clock.settle()
  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, hasSurvey: true }, surface: 'terminal' })
  expect(await ui.findAll({ type: 'Text' })).toEqual([])
  await ui.unmount()
})
