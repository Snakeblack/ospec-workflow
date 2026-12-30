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
// What the user does in the dialog: picks an option or types under Other
// (the text), closes it, or lets the engine's dialog resolve without them.
type Reply = string | { deny: string } | { answer: string; afkTimeoutMs?: number; followUp?: boolean }
type Asked = { question: string; header: string; options: Array<{ label: string; description?: string }> }

// One change of `ospec status --json`, open unless said otherwise.
function change(id: string, fields: Record<string, unknown> = {}) {
  return { change: id, status: 'open', kind: 'feature', ...fields }
}

function status(...changes: object[]): string {
  return JSON.stringify(changes.length > 0 ? { ok: true, command: 'status', changes } : { ok: true, command: 'status' })
}

// `ospec next --json` with the pending decision of its first open gate.
const PIN = 'A'.repeat(59) + '='
const SIGNATURE = 'B'.repeat(86) + '=='
function next(decision: Record<string, unknown> | null): string {
  return JSON.stringify({ ok: true, command: 'next', pending_decision: decision, dialog: { binding: 'a'.repeat(64), key: PIN } })
}

const RECORDED = JSON.stringify({ ok: true, command: 'record', changed: true })
const RAN = { result: { stdout: 'ran', stderr: '', interrupted: false } }

// The world beneath the mod: its manifest, or none, the status, the next step
// and the record ospec answers, whether the ospec of the PATH runs and the
// commands it outlasts the limit on, the surfaces the session draws on, the
// variables it sets, the commands it runs with their environment, the
// dialogs it opens and what the user does in them, and the notices it gives.
function world(on: On, options: { manifest?: string; isSent?: boolean | 'deny' } = {}) {
  const seen = {
    writes: [] as Array<{ name: string; value: string | undefined }>,
    runs: [] as Array<{ argv: readonly string[]; timeoutMs: number | undefined }>,
    envs: [] as Array<Readonly<Record<string, string>> | undefined>,
    inputs: [] as string[],
    notified: [] as string[],
    toasts: [] as string[],
    asks: [] as Array<{ question: string; header: string; options: string[]; descriptions: string[] }>,
    status: status() as Status,
    truncated: false,
    next: next(null) as Status,
    recorded: RECORDED as Status,
    surfaces: ['terminal'] as string[] | null,
    bash: RAN as object,
    reply: ((): Reply => ({ deny: 'no reply' })) as (question: string) => Reply,
    isOnPath: true,
    slowOnPath: [] as string[],
    // The language of the session's settings, none, or settings the host
    // does not serve.
    language: undefined as string | undefined | { deny: string },
  }
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('session.surfaces', () => (seen.surfaces ? { value: seen.surfaces } : { deny: 'refused by a mod above' }))
  on('fs.read', ($, e) =>
    options.manifest !== undefined && /[/\\]\.claude-plugin[/\\]plugin\.json$/.test(e.path) ? { value: options.manifest } : { deny: `ENOENT: ${e.path}` })
  on('env.set', ($, e) => {
    seen.writes.push({ name: e.name, value: e.value })
    return { value: {} }
  })
  on('process.run', ($, e) => {
    if (e.argv[0] === '/usr/bin/env') {
      const stdout = e.init?.stdin ? SIGNATURE : JSON.stringify({ pin: PIN, secret: 'C'.repeat(64) })
      return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    seen.runs.push({ argv: e.argv, timeoutMs: e.init?.timeoutMs })
    seen.envs.push(e.init?.env)
    if (e.init?.stdin !== undefined) seen.inputs.push(e.init.stdin)
    if (e.argv[0] === 'ospec' && !seen.isOnPath) return { deny: 'ENOENT: Executable not found in $PATH: "ospec"' }
    if (e.argv[0] === 'ospec' && seen.slowOnPath.includes(e.argv[1])) return { deny: 'timed out after 10000 ms' }
    const command = e.argv[0] === 'ospec' ? e.argv[1] : e.argv[2]
    const answer = command === 'next' ? seen.next : command === 'record' ? seen.recorded : seen.status
    if (typeof answer !== 'string') return answer
    const exitCode = answer.startsWith('{"ok":false') ? 1 : 0
    return { value: { exitCode, stdout: answer, stderr: '', isStdoutTruncated: seen.truncated, isStderrTruncated: false } }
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
  // The engine's AskUserQuestion under $.ui.ask, one question per call, and
  // a Bash that runs nothing.
  on('tool.call', ($, e) => {
    if (e.tool !== 'AskUserQuestion') return seen.bash
    const [asked] = (e as unknown as { questions: Asked[] }).questions
    seen.asks.push({
      question: asked.question,
      header: asked.header,
      options: asked.options.map(option => option.label),
      descriptions: asked.options.map(option => option.description ?? ''),
    })
    const reply = seen.reply(asked.question)
    if (typeof reply !== 'string' && 'deny' in reply) return reply
    const { answer, ...extra } = typeof reply === 'string' ? { answer: reply } : reply
    return { result: { questions: [asked], answers: { [asked.question]: answer }, ...extra } }
  })
  on('turn.complete', () => ({ text: 'done' }))
  // The engine reads every layer of the settings, and $.settings.read picks
  // the key asked for.
  on('settings.read', () => {
    const { language } = seen
    if (typeof language === 'object') return language
    return { value: language === undefined ? {} : { language } }
  })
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
  const values = new Map<string, unknown>([['root', root]])
  const engine = { plugins: LOADED as Plugins | { deny: string }, values }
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

// The dialog on a gate (E1.82).

const FACTS = 'Before the change is built, answer these behavior questions that neither the request nor the code settles.'
const APPROVE = 'This operation is destructive or irreversible. Approve it?'
const DECIDE = 'The agent asked the user a question no other gate asks. Answer it.'
const REMOVED = 'This refactor removes documentation lines that read like a contract. Do they state no contract?'
const MOVED = 'The base of this change moves to a later commit. Do they all belong to other changes?'
const ABANDON = 'Abandon this change? It is archived as abandoned, with no check, review or changelog entry.'
const RED = { label: 'Red', why: 'it matches the logo' }
const BLUE = { label: 'Blue', why: 'it reads better on white' }
const TWELVE = { label: '12', why: 'a page holds twelve' }
const TWENTY = { label: '20', why: 'fewer pages to turn' }
const FACTS_DECISION = {
  gate: 'open-facts',
  question: FACTS,
  questions: ['Which color, red or blue?', 'How many items?'],
  options: [
    { question: 'Which color, red or blue?', options: [RED, BLUE] },
    { question: 'How many items?', options: [TWELVE, TWENTY] },
  ],
}
// The descriptions an approval's options carry: none.
const PLAIN = ['', '']
// What the dialog asks of an approval gate, from the mod's table in the
// session's language, and its two options: the one that approves it and the
// one that leaves it for the chat (E1.158).
const ASKS = {
  'irreversible-operation': ['This operation is destructive or irreversible. Approve it?', 'Approve: run the operation', 'Reject: do not run it'],
  'contract-removal': [
    'This refactor removes a documentation line that reads like a contract (an HTTP route or a selector). Does it state a contract: a route, request, response or published API?',
    'Not a contract: stays a refactor',
    'A contract: raise the kind',
  ],
  'base-moved': [
    'The base of this change moves to a later commit, so the commits in between and the paths they change leave its diff. Do they all belong to other changes?',
    'Other changes: move the base',
    "Some are this one's: keep it",
  ],
  abandon: ['Abandon this change? It is archived as it is, without checks, reviews or a changelog entry, and the working tree stays as it is.', 'Abandon: archive it as it is', 'Keep it: the change goes on'],
} as const
const PREGUNTAS = {
  abandon: ['¿Abandonar este cambio? Se archiva tal como está, sin checks, revisiones ni entrada en el changelog, y el árbol de trabajo queda como está.', 'Abandonar: se archiva como está', 'Seguir: el cambio continúa'],
  'contract-removal': [
    'Este refactor quita una línea de documentación que parece un contrato (una ruta HTTP o un selector). ¿Declara un contrato: una ruta, una petición, una respuesta o una API publicada?',
    'No es contrato: sigue como refactor',
    'Es contrato: subo el tipo',
  ],
} as const
const STATUS_RUN = ['ospec', 'status', '--json']
const NEXT_RUN = ['ospec', 'next', '--change', 'a-change', '--json']

// The record of the dialog's answer, with ids alone in its arguments.
function recordRun(gate: string, ospec: readonly string[] = ['ospec']) {
  return [...ospec, 'record', 'gate', '--change', 'a-change', '--gate', gate, '--resolve', '--source', 'user-dialog', '--stdin', '--json']
}

// Its standard input: the answer and what the dialog showed of `decision`,
// with the options sixth only when it has them (E1.158).
function recordInput(answer: string, decision: Record<string, unknown>) {
  const shown = [decision.gate, decision.question, decision.reason ?? null, decision.questions ?? [], decision.superseded_by ?? null]
  return JSON.stringify({ answer, shown: JSON.stringify(Array.isArray(decision.options) && decision.options.length > 0 ? [...shown, decision.options] : shown), signature: SIGNATURE })
}

function resolved(gate: string, answer: string) {
  return `ospec: the user answered gate ${gate} of a-change in the dialog of ospec-workflow-mod, and the mod recorded it with --source user-dialog:\n${answer}\nThe gate is resolved: run ospec next --change a-change for the next step.`
}

// What the model reads of an approval the user did not give in the dialog.
function declined(gate: string, answer: string) {
  return `ospec: the user did not approve gate ${gate} of a-change in the dialog of ospec-workflow-mod, so the mod recorded nothing. Their answer:\n${answer}\nThe gate stays open: take up their answer in the chat, and record an answer only after they reply there.`
}

type Seen = ReturnType<typeof world>

// Past the base read of the start, what the next ospec call leaves: `gate`
// open on a-change, with the decision next gives for it.
async function opens($: Engine, clock: ReturnType<typeof mock.clock>, seen: Seen, gate: string, decision: Record<string, unknown>) {
  await $.session.start(SESSION)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: [gate] }))
  seen.next = next(decision)
}

test('the answers in the dialog resolve the gate a Bash call opened, before its result goes back', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await opens($, clock, seen, 'open-facts', FACTS_DECISION)
  // The recommended option picked, and a text typed under Other.
  seen.reply = question => (question.endsWith('red or blue?') ? 'Red (Recommended)' : 'Twelve, as today')
  const result = await $.tool.call({ tool: 'Bash', command: 'ospec record intent --change a-change' })
  await clock.settle()

  // Only the agent's question, without the gate's fixed one; its options, the
  // recommended one first and marked, each with its why (E1.158).
  expect(seen.asks).toEqual([
    { question: 'Which color, red or blue?', header: 'ospec 1/2', options: ['Red (Recommended)', 'Blue'], descriptions: [RED.why, BLUE.why] },
    { question: 'How many items?', header: 'ospec 2/2', options: ['12 (Recommended)', '20'], descriptions: [TWELVE.why, TWENTY.why] },
  ])
  const answer = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → Twelve, as today'
  // The gate is read again before the record, and the status after it.
  expect(seen.runs.map(run => run.argv)).toEqual([STATUS_RUN, STATUS_RUN, NEXT_RUN, NEXT_RUN, recordRun('open-facts'), STATUS_RUN])
  expect(seen.inputs).toEqual([recordInput(answer, FACTS_DECISION)])
  expect(seen.runs.every(run => run.timeoutMs === 10_000)).toBe(true)
  // The mark stays in the mod's own reads and write, including the fallback with an older status.
  expect(seen.envs).toEqual(seen.runs.map(() => ({ OSPEC_GATE_DIALOG: '1' })))
  expect(seen.writes.map(write => write.name)).toEqual(['OSPEC_CLAUDE_MOD'])
  expect(result).toEqual({ ...RAN, context: [resolved('open-facts', answer)] })
  expect(seen.notified).toEqual(['ospec: gate open-facts open on a-change'])
})

for (const [gate, decision, reply, asks, answer] of [
  [
    'user-decision',
    {
      gate: 'user-decision',
      question: DECIDE,
      reason: 'Ship it today?',
      questions: ['Ship it today?'],
      options: [{ question: 'Ship it today?', options: [{ label: 'Today', why: 'the fix is ready' }, { label: 'Tomorrow', why: 'after the review' }] }],
    },
    'Tomorrow',
    [{ question: 'Ship it today?', header: 'ospec', options: ['Today (Recommended)', 'Tomorrow'], descriptions: ['the fix is ready', 'after the review'] }],
    'Ship it today? → Tomorrow: after the review',
  ],
  [
    'contract-removal',
    // The reason ospec writes is not shown: the question and each line say it.
    { gate: 'contract-removal', question: REMOVED, reason: 'the refactor removes documentation lines that read like a contract: docs/api.md: "GET /pages" and 1 more', questions: ['GET /pages', '#menu'] },
    ASKS['contract-removal'][1],
    [
      { question: `ospec · a-change · contract-removal\n${ASKS['contract-removal'][0]}\nGET /pages`, header: 'ospec 1/2', options: ASKS['contract-removal'].slice(1), descriptions: PLAIN },
      { question: `ospec · a-change · contract-removal\n${ASKS['contract-removal'][0]}\n#menu`, header: 'ospec 2/2', options: ASKS['contract-removal'].slice(1), descriptions: PLAIN },
    ],
    `GET /pages → ${ASKS['contract-removal'][1]}\n#menu → ${ASKS['contract-removal'][1]}`,
  ],
  [
    'base-moved',
    { gate: 'base-moved', question: MOVED, questions: ['the base moves from a1 to b2, past 2 commits', 'paths that leave the diff: none', 'changes archived in between: none'] },
    ASKS['base-moved'][1],
    [
      {
        question: `ospec · a-change · base-moved\n${ASKS['base-moved'][0]}\nthe base moves from a1 to b2, past 2 commits\npaths that leave the diff: none\nchanges archived in between: none`,
        header: 'ospec',
        options: ASKS['base-moved'].slice(1),
        descriptions: PLAIN,
      },
    ],
    `${ASKS['base-moved'][0]} → ${ASKS['base-moved'][1]}`,
  ],
  [
    'abandon',
    { gate: 'abandon', question: ABANDON, reason: 'replaced by a smaller change', superseded_by: 'b-change' },
    ASKS.abandon[1],
    [{ question: `ospec · a-change · abandon\n${ASKS.abandon[0]}\nreplaced by a smaller change\nsuperseded by b-change`, header: 'ospec', options: ASKS.abandon.slice(1), descriptions: PLAIN }],
    `${ASKS.abandon[0]} → ${ASKS.abandon[1]}`,
  ],
] as const) {
  test(`the dialog of ${gate} asks its questions as ospec recorded them`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    await opens($, clock, seen, gate, decision)
    seen.reply = () => reply
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec check --change a-change' })).toEqual({ ...RAN, context: [resolved(gate, answer)] })
    expect(seen.asks).toEqual(asks)
    expect(seen.runs.filter(run => run.argv[1] === 'record').map(run => run.argv)).toEqual([recordRun(gate)])
    expect(seen.inputs).toEqual([recordInput(answer, decision)])
  })
}

test('an approval gate asks its question with what it approves, offers an option that approves it and one that does not, and the model reads an answer that does not approve it', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  const decision = { gate: 'irreversible-operation', question: APPROVE, reason: 'drop the old pages' }
  const [question, approve, reject] = ASKS['irreversible-operation']
  await opens($, clock, seen, 'irreversible-operation', decision)
  seen.reply = () => reject
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record gate --open' })).toEqual({ ...RAN, context: [declined('irreversible-operation', reject)] })
  expect(seen.asks).toEqual([{ question: `ospec · a-change · irreversible-operation\n${question}\ndrop the old pages`, header: 'ospec', options: [approve, reject], descriptions: PLAIN }])
  expect(seen.runs.filter(run => run.argv[1] === 'record')).toEqual([])
  expect(seen.notified).toEqual([
    'ospec: gate irreversible-operation open on a-change',
    'ospec: gate irreversible-operation on a-change left for the chat: the user did not approve it',
  ])

  // Opened again: a text typed under Other approves nothing either.
  seen.status = status(change('a-change'))
  await $.turn.complete(TURN)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['irreversible-operation'] }))
  seen.reply = () => 'only the pages of 2019'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record gate --open' })).toEqual({ ...RAN, context: [declined('irreversible-operation', 'only the pages of 2019')] })
  expect(seen.runs.filter(run => run.argv[1] === 'record')).toEqual([])

  // Resolved in the chat and opened again: the option that approves it
  // resolves it, recorded as the answer to the question the user saw.
  seen.status = status(change('a-change'))
  await $.turn.complete(TURN)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['irreversible-operation'] }))
  seen.reply = () => approve
  const answer = `${question} → ${approve}`
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record gate --open' })).toEqual({ ...RAN, context: [resolved('irreversible-operation', answer)] })
  expect(seen.runs.filter(run => run.argv[1] === 'record').map(run => run.argv)).toEqual([recordRun('irreversible-operation')])
  expect(seen.inputs).toEqual([recordInput(answer, decision)])
  // A gate without options shows the five elements of v2.214.0, so a mod and
  // a CLI of either version agree on it (E1.158).
  expect(JSON.parse(JSON.parse(seen.inputs[0]).shown)).toEqual(['irreversible-operation', APPROVE, 'drop the old pages', [], null])
})

for (const [name, reply, why] of [
  ['closed with Esc', { deny: 'the user dismissed the dialog' }, 'the dialog was closed'],
  ['resolved by itself while the user was idle', { answer: 'Red', afkTimeoutMs: 60_000 }, 'the dialog gave no answer of the user'],
  ['that asked for another round', { answer: 'Red', followUp: true }, 'the dialog gave no answer of the user'],
] as const) {
  test(`a dialog ${name} records nothing and leaves the gate for the chat`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    await opens($, clock, seen, 'open-facts', FACTS_DECISION)
    seen.reply = () => reply
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec record intent --change a-change' })).toEqual(RAN)
    await clock.settle()
    // The first question ends the dialog.
    expect(seen.asks.length).toBe(1)
    expect(seen.runs.map(run => run.argv)).toEqual([STATUS_RUN, STATUS_RUN, NEXT_RUN])
    expect(seen.notified).toEqual(['ospec: gate open-facts open on a-change', `ospec: gate open-facts on a-change left for the chat: ${why}`])
  })
}

test('a gate that changed while the dialog was open, or an answer ospec refuses, is left for the chat', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await opens($, clock, seen, 'open-facts', FACTS_DECISION)
  // The agent records the intent again while the user reads the dialog.
  seen.reply = () => {
    seen.next = next({ ...FACTS_DECISION, questions: ['Which color, red or green?', 'How many items?'] })
    return 'Red'
  }
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual(RAN)
  expect(seen.runs.filter(run => run.argv[1] === 'record')).toEqual([])
  expect(seen.notified[seen.notified.length - 1]).toBe('ospec: gate open-facts on a-change left for the chat: the gate changed while the dialog was open')

  // Opened again, and the ospec of the PATH does not know the source.
  seen.status = status(change('a-change'))
  await $.turn.complete(TURN)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
  seen.next = next(FACTS_DECISION)
  seen.reply = () => 'Red'
  seen.recorded = JSON.stringify({ ok: false, command: 'record', error: { code: 'invalid-source', message: 'unknown source: user-dialog' } })
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual(RAN)
  expect(seen.notified[seen.notified.length - 1]).toBe('ospec: gate open-facts on a-change left for the chat: ospec refused it (invalid-source)')

  // Opened again, and the gate changed between the mod's last look and the record.
  seen.status = status(change('a-change'))
  await $.turn.complete(TURN)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
  seen.recorded = JSON.stringify({ ok: false, command: 'record', error: { code: 'gate-changed', message: 'gate open-facts is not what the dialog showed' } })
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual(RAN)
  expect(seen.notified[seen.notified.length - 1]).toBe('ospec: gate open-facts on a-change left for the chat: the gate changed while the dialog was open')

  // Opened again, and a bare yes typed under Other: ospec refuses it, and the
  // model reads the user's answers and which question ospec names (E1.158).
  seen.status = status(change('a-change'))
  await $.turn.complete(TURN)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
  seen.reply = question => (question.endsWith('red or blue?') ? 'Red (Recommended)' : 'sí')
  const bare = 'gate open-facts asks questions with options, and a bare "si" to "How many items?" names none of its options'
  seen.recorded = JSON.stringify({ ok: false, command: 'record', error: { code: 'bare-yes-no', message: bare } })
  const answers = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → sí'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual({
    ...RAN,
    context: [
      `ospec: ospec refused the answers the user gave to gate open-facts of a-change in the dialog of ospec-workflow-mod, so the mod recorded nothing: ${bare}. Their answers:\n${answers}\nThe gate stays open: in the chat, ask again only the questions ospec names, each with its options, and once they reply, record those answers together with the others.`,
    ],
  })
  expect(seen.inputs[seen.inputs.length - 1]).toBe(recordInput(answers, FACTS_DECISION))
  expect(seen.notified[seen.notified.length - 1]).toBe('ospec: gate open-facts on a-change left for the chat: ospec refused it (bare-yes-no)')
})

test('a question without options opens no dialog, the model reads how to give them, and once they have them the dialog asks them', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await opens($, clock, seen, 'open-facts', { ...FACTS_DECISION, options: [FACTS_DECISION.options[0]] })
  seen.reply = () => 'Red'
  const said = 'ospec: gate open-facts of a-change asks a question without options, so the dialog of ospec-workflow-mod did not open: give each question its options, as ospec next --change a-change says, and the dialog asks them; if it does not open, ask them in the chat.'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record intent --change a-change' })).toEqual({ ...RAN, context: [said] })
  expect(seen.asks).toEqual([])
  expect(seen.runs.filter(run => run.argv[1] === 'record')).toEqual([])
  expect(seen.notified).toEqual(['ospec: gate open-facts open on a-change', 'ospec: gate open-facts on a-change left for the chat: a question has no options'])
  // Told once while it shows the same.
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })).toEqual(RAN)
  // The agent gives the other question its options: the gate shows them, so
  // the dialog asks it (E1.159).
  seen.next = next(FACTS_DECISION)
  const answer = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → Red'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record intent --change a-change' })).toEqual({ ...RAN, context: [resolved('open-facts', answer)] })
  expect(seen.asks.map(asked => asked.question)).toEqual(['Which color, red or blue?', 'How many items?'])
})

for (const language of ['Español', 'es-ES', 'spanish']) {
  test(`with the language of the settings at ${language} the dialog marks and answers in Spanish`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    seen.language = language
    await opens($, clock, seen, 'abandon', { gate: 'abandon', question: ABANDON, reason: 'lo sustituye un cambio menor', superseded_by: 'b-change' })
    seen.reply = () => PREGUNTAS.abandon[1]
    const answer = `${PREGUNTAS.abandon[0]} → ${PREGUNTAS.abandon[1]}`
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec abandon --change a-change' })).toEqual({ ...RAN, context: [resolved('abandon', answer)] })
    expect(seen.asks).toEqual([
      { question: `ospec · a-change · abandon\n${PREGUNTAS.abandon[0]}\nlo sustituye un cambio menor\nsustituido por b-change`, header: 'ospec', options: PREGUNTAS.abandon.slice(1), descriptions: PLAIN },
    ])

    seen.status = status(change('a-change'))
    await $.turn.complete(TURN)
    await clock.settle()
    seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
    seen.next = next(FACTS_DECISION)
    seen.reply = question => (question.endsWith('red or blue?') ? 'Blue' : '12 (recomendada)')
    const facts = 'Which color, red or blue? → Blue: it reads better on white\nHow many items? → 12: a page holds twelve'
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual({ ...RAN, context: [resolved('open-facts', facts)] })
    expect(seen.asks.slice(1).map(asked => asked.options)).toEqual([
      ['Red (recomendada)', 'Blue'],
      ['12 (recomendada)', '20'],
    ])

    // A line a refactor removes: the option that says it is a contract
    // records nothing, and the model reads it.
    seen.status = status(change('a-change'))
    await $.turn.complete(TURN)
    await clock.settle()
    seen.status = status(change('a-change', { open_gates: ['contract-removal'] }))
    seen.next = next({ gate: 'contract-removal', question: REMOVED, questions: ['GET /pages'] })
    seen.reply = () => PREGUNTAS['contract-removal'][2]
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec check --change a-change' })).toEqual({ ...RAN, context: [declined('contract-removal', PREGUNTAS['contract-removal'][2])] })
    expect(seen.asks[3]).toEqual({
      question: `ospec · a-change · contract-removal\n${PREGUNTAS['contract-removal'][0]}\nGET /pages`,
      header: 'ospec',
      options: PREGUNTAS['contract-removal'].slice(1),
      descriptions: PLAIN,
    })
    expect(seen.runs.filter(run => run.argv[1] === 'record').map(run => run.argv)).toEqual([recordRun('abandon'), recordRun('open-facts')])
  })
}

for (const [name, language] of [
  ['another language', 'English'],
  ['a language like Spanish only in its first letters', 'estonian'],
  ['no language', undefined],
  ['settings the host does not serve', { deny: 'no implementation for settings.read' }],
] as const) {
  test(`with ${name} in the settings the dialog speaks English`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    seen.language = language
    await opens($, clock, seen, 'irreversible-operation', { gate: 'irreversible-operation', question: APPROVE, reason: 'drop the old pages' })
    const [question, approve, reject] = ASKS['irreversible-operation']
    seen.reply = () => approve
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec record gate --open' })).toEqual({ ...RAN, context: [resolved('irreversible-operation', `${question} → ${approve}`)] })
    expect(seen.asks.map(asked => asked.options)).toEqual([[approve, reject]])
  })
}

test('the free text of an answer goes on standard input, never in the arguments, also by the ospec-workflow plugin', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  stateWith(on, '/plugins/ospec-workflow/2.212.0')
  await opens($, clock, seen, 'open-facts', FACTS_DECISION)
  // Quotes, & and % that a batch file on the way would read again.
  seen.reply = (question: string) => (question.includes('How many') ? '3 %PATH%' : 'Red "&calc&')
  seen.isOnPath = false
  await $.tool.call({ tool: 'Bash', command: 'ospec next' })
  const answer = 'Which color, red or blue? → Red "&calc&\nHow many items? → 3 %PATH%'
  expect(seen.runs.filter(run => run.argv.includes('record')).map(run => run.argv)).toEqual([
    recordRun('open-facts'),
    recordRun('open-facts', ['node', '/plugins/ospec-workflow/2.212.0/scripts/ospec.js']),
  ])
  expect(seen.inputs).toEqual([recordInput(answer, FACTS_DECISION), recordInput(answer, FACTS_DECISION)])
  expect(seen.envs.filter((env, i) => env !== undefined && seen.runs[i].argv.includes('record'))).toEqual([{ OSPEC_GATE_DIALOG: '1' }, { OSPEC_GATE_DIALOG: '1' }])
})

// The folder of the plugin goes in the arguments of node, and a node on the
// PATH may be a batch file (a shim of a version manager) whose cmd.exe reads
// them again when it forwards %*: a folder with one of these characters, or
// a control character, is never run.
const REREAD = [...'&|<>^%"!()', '\t', '\n', '\r', '\u001b', '\u007f', '\u0085', '\u009b']
const PLAIN_ROOTS = [
  ['spaces and letters with a tilde', 'C:\\Users\\Ana María\\.claude\\plugins\\cache\\ospec-tools\\ospec-workflow\\2.212.0'],
  ['letters with a tilde', '/home/josé/.claude/plugins/cache/ospec-tools/ospec-workflow/2.212.0'],
  ['spaces', '/home/me/my plugins/ospec-workflow/2.212.0'],
] as const

function named(char: string): string {
  return /\p{Cc}/u.test(char) ? `U+${char.codePointAt(0)?.toString(16).toUpperCase().padStart(4, '0')}` : char
}

for (const char of REREAD) {
  test(`without ospec on the PATH the band does not run the ospec-workflow plugin from a folder with ${named(char)}`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    stateWith(on, `/plugins/a${char}b/ospec-workflow/2.212.0`)
    seen.isOnPath = false
    seen.status = status(change('a-change'))
    await $.session.start(SESSION)
    await clock.settle()
    expect(seen.runs.map(run => run.argv)).toEqual([STATUS_RUN])
    expect(await band($, 'terminal')).toEqual([])
  })
}

for (const char of ['&', '%']) {
  test(`the answer is not recorded by the ospec-workflow plugin from a folder with ${char}, and the gate stays for the chat`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    stateWith(on, `/plugins/a${char}b/ospec-workflow/2.212.0`)
    await opens($, clock, seen, 'open-facts', FACTS_DECISION)
    seen.reply = () => 'Red'
    // The ospec of the PATH reads, and outlasts the limit on the record.
    seen.slowOnPath = ['record']
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual(RAN)
    expect(seen.asks.length).toBe(2)
    expect(seen.runs.filter(run => run.argv.includes('record')).map(run => run.argv)).toEqual([recordRun('open-facts')])
    expect(seen.runs.filter(run => run.argv[0] === 'node')).toEqual([])
    expect(seen.notified).toEqual(['ospec: gate open-facts open on a-change', 'ospec: gate open-facts on a-change left for the chat: ospec did not run'])
  })
}

for (const [name, root] of PLAIN_ROOTS) {
  test(`a folder of the ospec-workflow plugin with ${name} is run by node, for the band and to record`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    stateWith(on, root)
    seen.isOnPath = false
    seen.status = status(change('a-change'))
    const plugin = ['node', `${root}/scripts/ospec.js`]
    await $.session.start(SESSION)
    await clock.settle()
    expect(seen.runs.map(run => run.argv)).toEqual([STATUS_RUN, [...plugin, 'status', '--json']])
    expect(await band($, 'terminal')).toEqual(['ospec · a-change'])

    seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
    seen.next = next(FACTS_DECISION)
    seen.reply = () => 'Red'
    const answer = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → Red'
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual({ ...RAN, context: [resolved('open-facts', answer)] })
    expect(seen.runs.filter(run => run.argv.includes('record')).map(run => run.argv)).toEqual([recordRun('open-facts'), recordRun('open-facts', plugin)])
  })
}

test('without a surface to ask on, as in a -p run, no dialog opens and the gate stays for the chat', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  seen.surfaces = []
  await $.session.start({ ...SESSION, isInteractive: false })
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
  seen.next = next(FACTS_DECISION)
  seen.reply = () => 'Red'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record intent --change a-change' })).toEqual(RAN)
  await clock.settle()
  expect(seen.asks).toEqual([])
  expect(seen.runs.map(run => run.argv)).toEqual([STATUS_RUN, STATUS_RUN])
  expect(seen.notified).toEqual(['ospec: gate open-facts open on a-change'])
})

for (const isInteractive of [true, false]) {
  test(`where the surfaces cannot be read, a session that started ${isInteractive ? '' : 'not '}interactive ${isInteractive ? 'asks' : 'does not ask'}`, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    seen.surfaces = null
    await $.session.start({ ...SESSION, isInteractive })
    await clock.settle()
    seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
    seen.next = next(FACTS_DECISION)
    seen.reply = () => ({ deny: 'the user dismissed the dialog' })
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec record intent --change a-change' })).toEqual(RAN)
    expect(seen.asks.length).toBe(isInteractive ? 1 : 0)
  })
}

test('E1.166: a reload remembers the open question, asks on changed options and forgets on closure', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  const { values } = stateWith(on, '/plugins/ospec-workflow')
  const call = () => $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })
  const gate = 'open-facts'
  const shown = JSON.parse(recordInput('', FACTS_DECISION)).shown
  values.set('taken', [{ change: 'a-change', gate, shown }])
  const show = (decision: Record<string, unknown>) => {
    seen.next = next(decision)
    const { pending_decision, dialog } = JSON.parse(seen.next)
    seen.status = status(change('a-change', { open_gates: [gate], pending_decision, dialog }))
  }
  show(FACTS_DECISION)
  await $.session.start(SESSION)
  await clock.settle()
  await call()
  expect(seen.asks.length).toBe(0)
  const changed = { ...FACTS_DECISION, options: [{ ...FACTS_DECISION.options[0], options: [BLUE, RED] }, FACTS_DECISION.options[1]] }
  show(changed)
  await call()
  await call()
  expect(seen.asks.length).toBe(1)
  expect(values.get('taken')).toEqual([{ change: 'a-change', gate, shown: JSON.parse(recordInput('', changed)).shown }])
  expect(seen.runs.filter(run => run.argv.includes('next'))).toEqual([])
  seen.status = status(change('a-change'))
  await call()
  expect(values.get('taken')).toEqual([])
  show(changed)
  seen.reply = () => 'Blue'
  await call()
  expect(seen.asks.length).toBe(3)
  expect(seen.runs.filter(run => run.argv.includes('next')).length).toBe(1)
  expect(seen.runs.filter(run => run.argv.includes('record')).length).toBe(1)
})

// E1.159: the dialog asks about the gate next puts first on each change the
// call names, once while it stays open and shows the same, also one open when
// the session started and one that opened behind another.
test('a gate open when the session started is asked at the first ospec call that names its change, once while it stays open', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
  seen.next = next(FACTS_DECISION)
  await $.session.start(SESSION)
  await clock.settle()
  // The user closes the dialog: the gate stays for the chat.
  seen.reply = () => ({ deny: 'the user dismissed the dialog' })
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })).toEqual(RAN)
  expect(seen.asks.length).toBe(1)
  // Another call while it stays open asks nothing.
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })).toEqual(RAN)
  expect(seen.asks.length).toBe(1)
  expect(seen.runs.filter(run => run.argv[1] === 'next')).toEqual([{ argv: NEXT_RUN, timeoutMs: 10_000 }, { argv: NEXT_RUN, timeoutMs: 10_000 }])
  // Answered in the chat and asked again: a gate open anew is asked anew.
  seen.status = status(change('a-change'))
  await $.turn.complete(TURN)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }))
  seen.reply = question => (question.endsWith('red or blue?') ? 'Red (Recommended)' : '12 (Recommended)')
  const answer = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → 12: a page holds twelve'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })).toEqual({ ...RAN, context: [resolved('open-facts', answer)] })
  expect(seen.asks.length).toBe(3)
  // The band showed it at the start, so only its opening anew gives a notice.
  expect(seen.notified).toEqual(['ospec: gate open-facts on a-change left for the chat: the dialog was closed', 'ospec: gate open-facts open on a-change'])
})

test('a gate that opened behind another is asked once next puts it first', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await $.session.start(SESSION)
  await clock.settle()
  seen.status = status(change('a-change', { open_gates: ['open-facts', 'user-decision'] }))
  seen.next = next(FACTS_DECISION)
  seen.reply = question => (question.endsWith('red or blue?') ? 'Red' : '12')
  const facts = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → 12: a page holds twelve'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec record gate --open' })).toEqual({ ...RAN, context: [resolved('open-facts', facts)] })
  seen.status = status(change('a-change', { open_gates: ['user-decision'] }))
  seen.next = next({ gate: 'user-decision', question: DECIDE, reason: 'Ship it today?', questions: ['Ship it today?'], options: [{ question: 'Ship it today?', options: [{ label: 'Today', why: 'the fix is ready' }, { label: 'Tomorrow', why: 'after the review' }] }] })
  seen.reply = () => 'Today (Recommended)'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })).toEqual({ ...RAN, context: [resolved('user-decision', 'Ship it today? → Today: the fix is ready')] })
  expect(seen.asks.map(asked => asked.question)).toEqual(['Which color, red or blue?', 'How many items?', 'Ship it today?'])
  expect(seen.runs.filter(run => run.argv[1] === 'record').map(run => run.argv)).toEqual([recordRun('open-facts'), recordRun('user-decision')])
})

test('a gate on a change the call does not name is left alone until a call names it', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  // a-change was left with its open-facts gate open before the session.
  seen.status = status(change('a-change', { open_gates: ['open-facts'] }), change('b-change'))
  seen.next = next(FACTS_DECISION)
  await $.session.start(SESSION)
  await clock.settle()
  // A call on another change, or one that names none, asks nothing.
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change b-change' })).toEqual(RAN)
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec status' })).toEqual(RAN)
  expect(seen.asks.length).toBe(0)
  expect(seen.runs.filter(run => run.argv[1] === 'next')).toEqual([])
  // The call that names it asks it.
  seen.reply = question => (question.endsWith('red or blue?') ? 'Red' : '12')
  const answer = 'Which color, red or blue? → Red: it matches the logo\nHow many items? → 12: a page holds twelve'
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change=a-change' })).toEqual({ ...RAN, context: [resolved('open-facts', answer)] })
})

test('no dialog opens for the ambiguous intent, an approval gate the table does not know or a text it does not show', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  seen.reply = () => 'Red'
  await $.session.start(SESSION)
  await clock.settle()
  const call = async (...changes: object[]) => {
    seen.status = status(...changes)
    expect(await $.tool.call({ tool: 'Bash', command: 'ospec next' })).toEqual(RAN)
  }
  // The ambiguous intent, which record intent takes in text.
  seen.next = next({ gate: 'ambiguous-intent', question: 'What must this change achieve?', reason: 'Make it better.' })
  await call(change('b-change', { kind: null, open_gates: ['ambiguous-intent'] }))
  // An approval gate the mod's table does not know, from a later ospec.
  seen.next = next({ gate: 'later-gate', question: 'Approve what a later ospec asks?', reason: 'drop the old pages' })
  await call(change('l-change', { open_gates: ['later-gate'] }))
  // An escape sequence or a bidi mark in a text of the gate.
  for (const [id, reason] of [
    ['c-change', 'Ship it?\u001b]52;c;eA==\u0007'],
    ['d-change', 'Ship ‮it?'],
    ['e-change', 'Ship\u061c it?'],
    ['f-change', 'Ship\u00ad it?'],
    ['g-change', 'Ship\u180e it?'],
    ['h-change', 'Ship it?\u{E0041}'],
    ['i-change', 'Ship it?\ufe0f'],
  ]) {
    const options = [{ label: 'Today', why: 'it is ready' }, { label: 'Tomorrow', why: 'after the review' }]
    seen.next = next({ gate: 'user-decision', question: DECIDE, reason, questions: [reason], options: [{ question: reason, options }] })
    await call(change(id, { open_gates: ['user-decision'] }))
  }
  // Or in an option or its why.
  for (const [id, option] of [
    ['j-change', { label: 'Today\u001b[2J', why: 'it is ready' }],
    ['k-change', { label: 'Today', why: 'it is ‮ready' }],
  ]) {
    const options = [option, { label: 'Tomorrow', why: 'after the review' }]
    seen.next = next({ gate: 'user-decision', question: DECIDE, reason: 'Ship it?', questions: ['Ship it?'], options: [{ question: 'Ship it?', options }] })
    await call(change(id, { open_gates: ['user-decision'] }))
  }
  expect(seen.asks).toEqual([])
  expect(seen.runs.filter(run => run.argv[1] === 'record')).toEqual([])
})

test('the model\'s own AskUserQuestion passes as it came and records nothing', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await opens($, clock, seen, 'open-facts', FACTS_DECISION)
  const asked = { question: 'Which color, red or blue?', header: 'Color', options: [{ label: 'Red' }, { label: 'Blue' }], multiSelect: false }
  seen.reply = () => 'Blue'
  expect(await $.tool.call({ tool: 'AskUserQuestion', questions: [asked] })).toEqual({ result: { questions: [asked], answers: { 'Which color, red or blue?': 'Blue' } } })
  await clock.settle()
  expect(seen.runs.map(run => run.argv)).toEqual([STATUS_RUN])
})

test('an unpaired session keeps the decision for the chat without asking or recording', async ($, on) => {
  const clock = mock.clock(on)
  const seen = world(on)
  await opens($, clock, seen, 'open-facts', FACTS_DECISION)
  seen.next = next(FACTS_DECISION).replace(PIN, 'another')
  expect(await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })).toEqual(RAN)
  expect(seen.asks).toEqual([])
  expect(seen.runs.filter(run => run.argv.includes('record'))).toEqual([])
  expect(seen.notified[seen.notified.length - 1]).toBe('ospec: gate open-facts on a-change left for the chat: confirm this session key outside the agent: ' + PIN)
  seen.next = next(FACTS_DECISION)
  seen.reply = question => question.startsWith('Which') ? 'Blue' : '20'
  await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })
  expect(seen.asks.length).toBe(2)
  expect(seen.inputs).toEqual([recordInput('Which color, red or blue? → Blue: it reads better on white\nHow many items? → 20: fewer pages to turn', FACTS_DECISION)])
})

for (const [language, marker] of [['English', '(Recommended)'], ['es-ES', '(recomendada)']]) {
  test('E1.166: a recommendation cannot shadow a real option in ' + language, async ($, on) => {
    const clock = mock.clock(on)
    const seen = world(on)
    seen.language = language
    const question = 'When?'
    const label = 'Now ' + marker
    const options = [{ label: 'Now', why: 'ready' }, { label, why: 'later' }]
    const decision = { gate: 'user-decision', question: DECIDE, reason: question, questions: [question], options: [{ question, options }] }
    await opens($, clock, seen, decision.gate, decision)
    seen.reply = () => '1. ' + label
    await $.tool.call({ tool: 'Bash', command: 'ospec next --change a-change' })
    expect(seen.asks).toEqual([{ question, header: 'ospec', options: ['1. ' + label, label], descriptions: ['ready', 'later'] }])
    expect(seen.inputs).toEqual([recordInput('When? → Now: ready', decision)])
  })
}

// E1.85. The test engine supplies only the agent, CLI and filesystem
// boundaries. A rejected call must not reach the tool underneath the mod.
function workers(on: On) {
  const files = new Map<string, string>([['/work', '/work'], ['/work/src', '/work/src'], ['/work/src/a.ts', '/work/src/a.ts']])
  const calls: string[] = []
  const agents = new Map<string, string>()
  const prompts: string[] = []
  let sequence = 0
  on('agent.spawn', ($, e) => {
    prompts.push(e.prompt)
    const agentId = 'agent-' + ++sequence
    agents.set(agentId, e.subagentType)
    return { agentId, model: 'test' }
  })
  on('agent.list', () => ({ value: [...agents].map(([id, type]) => ({
    id, type, status: 'running', description: 'build',
    kind: 'local_agent', taskStatus: 'running', label: id, startTime: 1, cwd: '/work',
    tokenCount: 0, tokenSamples: [], hasRow: false,
  })) }))
  on('session.cwd', () => ({ value: '/work' }))
  on('fs.stat', ($, e) => {
    // The Windows test engine expands /work to a drive-qualified path.
    const key = e.path.replace(/^[a-z]:[\\/]work(?=[\\/]|$)/i, '/work').replace(/\\/g, '/')
    const realPath = files.get(key)
    if (!realPath) return { deny: 'stat failed: ENOENT' }
    if (realPath === 'denied') return { deny: 'permission denied' }
    return { value: { kind: e.path.endsWith('.ts') ? 'file' : 'dir', size: 0, mtimeMs: 1, isLink: false, ...(e.resolve ? { realPath } : {}) } }
  })
  on('tool.call', { tool: 'Edit' }, ($, e) => { calls.push(e.file_path); return { result: {} } })
  on('tool.call', { tool: 'Write' }, ($, e) => { calls.push(e.file_path); return { result: {} } })
  return { seen: world(on), files, calls, agents, prompts }
}

function assigned(change: string, paths: string[], unit = 1) {
  return JSON.stringify({ ok: true, command: 'next', change, status: 'open', worker: { unit, paths } })
}

const spawn = (change: string, subagentType = 'ospec-workflow:idd-worker') => ({
  subagentType, prompt: 'Build the IDD change ' + change, tool_use_id: change, description: 'build', parentModel: 'test', background: true, fork: false, provider: { plugin: 'ospec-workflow', tier: 'user' as const },
})

function edit(file_path: string, agentId?: string) {
  return { tool: 'Edit', file_path, old_string: 'old', new_string: 'new', agentId } as const
}
function write(file_path: string, agentId?: string) {
  return { tool: 'Write', file_path, content: 'private', agentId } as const
}

const LOG = { path: 'idd/alpha/change.md', section: 'Request and answers', entries: 3 }
const DIGEST = 'sha256:' + 'd'.repeat(64)
const BRIEF = { has_request: true, request_log: LOG }

test('E1.87: append the exact unit, pending obligations and literal references in one read', async ($, on) => {
  const { seen, prompts } = workers(on)
  seen.next = JSON.stringify({
    ...JSON.parse(assigned('alpha', ['src/a.ts', 'tests/a "b".ts'], 2)),
    delegation: { paths: ['other.ts'] }, intent: { request: 'private words' },
    pending_obligations: [{ id: 'checks-pass' }, { id: 'living-doc' }], spawn_context: BRIEF,
  })
  for (const [type, prompt] of [['idd-worker', ' alpha '], ['ospec-workflow:idd-worker', '  Build the IDD change alpha.\r\n']]) {
    await $.agent.spawn({ ...spawn('alpha', type), prompt })
    expect(prompts.at(-1)).toBe(prompt + '\n\n' + [
      'ospec IDD change alpha',
      'Pending obligations: checks-pass, living-doc',
      'R5 unit 2 (edit only these paths): ["src/a.ts","tests/a \\"b\\".ts"]',
      'Literal references: idd/alpha/change.md, Request and answers (Request, Answer 1 to Answer 2)',
    ].join('\n'))
  }
  expect(seen.runs.length).toBe(2)
})

test('E1.87: no invented log, no untrusted reference and no change to the worker guard', async ($, on) => {
  const { seen, prompts, calls } = workers(on)
  const info = JSON.parse(assigned('alpha', ['src/a.ts']))
  seen.next = JSON.stringify({ ...info, spawn_context: { has_request: true } })
  await $.agent.spawn(spawn('alpha'))
  expect(prompts[0].includes('idd/alpha/state.yaml, intent.request')).toBe(true)
  expect(prompts[0].includes('change.md')).toBe(false)
  seen.next = JSON.stringify({ ...info, spawn_context: { ...BRIEF, request_log: { ...LOG, path: '../beta/change.md' } } })
  const result = await $.agent.spawn(spawn('alpha'))
  expect(prompts[1]).toBe(spawn('alpha').prompt)
  await $.tool.call(edit('src/b.ts', result.agentId))
  expect(calls).toEqual([])
})

test('E1.87: an answer-only log starts at Answer 1 and older CLIs leave the worker prompt alone', async ($, on) => {
  const { seen, prompts } = workers(on)
  const input = spawn('alpha')
  const response = assigned('alpha', ['src/a.ts'])
  seen.next = response
  await $.agent.spawn(input)
  expect(prompts[0]).toBe(input.prompt)
  const context = { has_request: false, request_log: { ...LOG, entries: 1 } }
  seen.next = JSON.stringify({ ...JSON.parse(response), spawn_context: context })
  await $.agent.spawn(input)
  expect(prompts[1].endsWith('idd/alpha/change.md, Request and answers (Answer 1)')).toBe(true)
  await $.agent.spawn({ ...input, subagentType: 'idd-worker', provider: { plugin: 'other', tier: 'user' } })
  expect(prompts[2]).toBe(input.prompt)
})

function reviewing(role: string) {
  return change('alpha', {
    execution_diagnostic: { operation: role, request_digest: DIGEST, pending: true },
    obligations: { pending: ['trust-review', 'checks-pass'], satisfied: ['boundary-tests'] },
    spawn_context: { ...BRIEF, paths: ['src/a.ts', 'tests/b.ts'] },
  })
}

test('E1.87: trust and correction keep their request and get only the matching read-only context', async ($, on) => {
  const { seen, prompts } = workers(on)
  for (const role of ['review-trust', 'review-correction']) {
    const request = { [role === 'review-trust' ? 'reviewer' : 'validator']: role, request_digest: DIGEST, paths: ['src/a.ts'] }
    seen.status = status(change('beta'), reviewing(role))
    for (const type of [role, 'ospec-workflow:' + role]) {
      const prompt = 'Review this request.\n' + JSON.stringify(request, null, 2) + '\n'
      await $.agent.spawn({ ...spawn('alpha', type), prompt })
      expect(prompts.at(-1)).toBe(prompt + '\n\n' + [
        'ospec IDD change alpha',
        'Pending obligations: trust-review, checks-pass',
        'R5 plan (read-only context, keep the original review scope): ["src/a.ts","tests/b.ts"]',
        'Literal references: idd/alpha/change.md, Request and answers (Request, Answer 1 to Answer 2)',
      ].join('\n'))
    }
  }
  expect(seen.runs.map(run => run.argv)).toEqual(Array(4).fill(['ospec', 'status', '--json']))
})

test('E1.87: ambiguous, stale or unavailable review data leaves the prompt intact', async ($, on) => {
  const { seen, prompts } = workers(on)
  const review = reviewing('review-trust')
  const prompt = 'request_digest ' + DIGEST
  for (const reply of [
    status(review, { ...review, change: 'beta' }), status(reviewing('review-correction')),
    status({ ...review, status: 'closed' }), status({ ...review, spawn_context: undefined }),
    status({ ...review, spawn_context: { ...BRIEF, paths: ['src/\u202ea.ts'] } }),
    status({ ...review, execution_diagnostic: { operation: 'review-trust', request_digest: DIGEST, pending: false } }),
    status(), '{', { deny: 'timeout' },
  ]) {
    seen.status = reply
    await $.agent.spawn({ ...spawn('alpha', 'review-trust'), prompt })
    expect(prompts.at(-1)).toBe(prompt)
  }
  seen.status = status(review)
  for (const text of ['No digest', prompt + 'x', prompt + '-old', prompt + '\nrequest_digest sha256:' + 'a'.repeat(64), prompt.replace('d'.repeat(64), 'e'.repeat(64))]) {
    await $.agent.spawn({ ...spawn('alpha', 'review-trust'), prompt: text })
    expect(prompts.at(-1)).toBe(text)
  }
  await $.agent.spawn({ ...spawn('alpha', 'review-trust'), prompt })
  expect(prompts.at(-1)?.startsWith(prompt + '\n\nospec IDD change alpha')).toBe(true)
})

test('E1.87: unrelated agents receive the original prompt without any lookup', async ($, on) => {
  const { seen, prompts } = workers(on)
  seen.status = status(reviewing('review-trust'))
  const prompt = JSON.stringify({ request_digest: DIGEST })
  for (const type of ['idd-explorer', 'review-runtime', 'other:review-trust', 'other:idd-worker', 'review-trust-extra']) {
    await $.agent.spawn({ ...spawn('alpha', type), prompt })
    expect(prompts.at(-1)).toBe(prompt)
  }
  await $.agent.spawn({ ...spawn('alpha', 'review-trust'), provider: { plugin: 'other', tier: 'user' }, prompt })
  expect(prompts.at(-1)).toBe(prompt)
  expect(seen.runs).toEqual([])
})

test('E1.87: even valid JSON in a truncated status cannot identify a unique review', async ($, on) => {
  const { prompts, seen } = workers(on)
  seen.status = status(reviewing('review-trust'))
  seen.truncated = true
  const prompt = JSON.stringify({ request_digest: DIGEST })
  await $.agent.spawn({ ...spawn('alpha', 'review-trust'), prompt })
  expect(prompts).toEqual([prompt])
})

test('E1.85: exact files only for the worker, main and other agents pass unchanged', async ($, on) => {
  const { seen, calls } = workers(on)
  seen.next = assigned('alpha', ['src/a.ts', 'src/new.ts'])
  const { agentId } = await $.agent.spawn(spawn('alpha'))
  expect(agentId).toBe('agent-1')
  expect(seen.runs[0].argv).toEqual(['ospec', 'next', '--change', 'alpha', '--json'])
  expect((await $.tool.call(edit('/work/src/a.ts', agentId))).deny).toBe(undefined)
  expect((await $.tool.call(write('src/new.ts', agentId))).deny).toBe(undefined)
  for (const path of ['src/a.ts.bak', 'src', '../work/src/a.ts', '/work2/src/a.ts', '/work/src/../b.ts', '/outside', '', '~/.env']) {
    expect(Boolean((await $.tool.call(edit(path, agentId))).deny)).toBe(true)
    expect(Boolean((await $.tool.call(write(path, agentId))).deny)).toBe(true)
  }
  expect(calls).toEqual(['/work/src/a.ts', 'src/new.ts'])
  expect((await $.tool.call(write('outside'))).deny).toBe(undefined)
  const other = await $.agent.spawn(spawn('foreign', 'other:idd-worker'))
  expect((await $.tool.call(edit('outside', other.agentId))).deny).toBe(undefined)
  expect(calls).toEqual(['/work/src/a.ts', 'src/new.ts', 'outside', 'outside'])
})

test('E1.85: simultaneous workers retain separate assignments and recheck their own unit', async ($, on) => {
  const { seen, calls } = workers(on)
  seen.next = assigned('alpha', ['src/a.ts'])
  const first = await $.agent.spawn(spawn('alpha', 'idd-worker'))
  seen.next = assigned('beta', ['src/b.ts'])
  const second = await $.agent.spawn(spawn('beta'))
  expect((await $.tool.call(write('/work/src/b.ts', second.agentId))).deny).toBe(undefined)
  expect(Boolean((await $.tool.call(write('/work/src/b.ts', first.agentId))).deny)).toBe(true)
  seen.next = assigned('alpha', ['src/a.ts'])
  expect((await $.tool.call(edit('src/a.ts', first.agentId))).deny).toBe(undefined)
  expect(Boolean((await $.tool.call(edit('src/a.ts', second.agentId))).deny)).toBe(true)
  seen.next = assigned('alpha', ['src/a.ts'], 2)
  expect(Boolean((await $.tool.call(edit('src/a.ts', first.agentId))).deny)).toBe(true)
  seen.next = assigned('alpha', ['src/a.ts', 'src/b.ts'])
  expect(Boolean((await $.tool.call(write('src/b.ts', first.agentId))).deny)).toBe(true)
  expect(calls).toEqual(['/work/src/b.ts', 'src/a.ts'])
})

test('E1.85: unreadable or stale grants never reach the tool, including after a completed worker', async ($, on) => {
  const { seen, agents, calls } = workers(on)
  const current = assigned('alpha', ['src/a.ts'])
  const bad = ['{', next(null), assigned('beta', ['src/a.ts']), assigned('alpha', []), assigned('alpha', ['../src/a.ts']), { deny: 'unavailable' }]
  for (const answer of bad) {
    seen.next = answer
    expect(Boolean((await $.agent.spawn(spawn('alpha'))).deny)).toBe(true)
  }
  seen.next = current
  expect(Boolean((await $.agent.spawn(spawn('alpha;private'))).deny)).toBe(true)
  agents.set('unbound', 'idd-worker')
  expect(Boolean((await $.tool.call(edit('src/a.ts', 'unbound'))).deny)).toBe(true)
  const { agentId } = await $.agent.spawn(spawn('alpha'))
  for (const answer of bad) {
    seen.next = answer
    expect(Boolean((await $.tool.call(edit('src/a.ts', agentId))).deny)).toBe(true)
  }
  seen.next = current
  await $.turn.complete({ ...TURN, agentId })
  expect(Boolean((await $.tool.call(write('src/a.ts', agentId))).deny)).toBe(true)
  expect(calls).toEqual([])
})

test('E1.85: the resolved file or parent must still land at the planned name', async ($, on) => {
  const { seen, files, calls } = workers(on)
  seen.next = assigned('alpha', ['src/a.ts', 'src/new.ts'])
  const { agentId } = await $.agent.spawn(spawn('alpha'))
  files.set('/work/src/a.ts', '/outside/a.ts')
  files.set('/work/src', '/outside')
  expect(Boolean((await $.tool.call(edit('src/a.ts', agentId))).deny)).toBe(true)
  expect(Boolean((await $.tool.call(write('src/new.ts', agentId))).deny)).toBe(true)
  files.set('/work/src', '/work/src')
  files.set('/work/src/new.ts', 'denied')
  expect(Boolean((await $.tool.call(write('src/new.ts', agentId))).deny)).toBe(true)
  expect(calls).toEqual([])
})

test('E1.85: a reload uses the session assignment and the current CLI reply, never the prompt as a grant', async ($, on) => {
  const { seen, calls, agents } = workers(on)
  agents.set('resumed', 'idd-worker')
  const { values } = stateWith(on, '/plugins/ospec-workflow')
  values.set('worker', { change: 'alpha', unit: 1, paths: ['src/a.ts'], cwd: '/work' })
  seen.next = assigned('alpha', ['src/a.ts'])
  expect((await $.tool.call(edit('./src/a.ts', 'resumed'))).deny).toBe(undefined)
  seen.next = assigned('alpha', ['src/b.ts'])
  expect(Boolean((await $.tool.call(edit('src/a.ts', 'resumed'))).deny)).toBe(true)
  expect(Boolean((await $.tool.call(write('src/b.ts', 'resumed'))).deny)).toBe(true)
  expect(calls).toEqual(['./src/a.ts'])
})

test('E1.85: a worker whose assignment cannot be saved never edits', async ($, on) => {
  const { seen, calls, agents } = workers(on)
  on('state.set', { plugin: PLUGIN, key: 'worker' }, () => ({ deny: 'state unavailable' }))
  seen.next = assigned('alpha', ['src/a.ts'])
  const result = await $.agent.spawn(spawn('alpha'))
  expect(result.agentId).toBe('agent-1')
  agents.clear()
  expect(Boolean((await $.tool.call(write('src/a.ts', result.agentId))).deny)).toBe(true)
  expect(Boolean((await $.tool.call(edit('src/a.ts', result.agentId))).deny)).toBe(true)
  expect(calls).toEqual([])
})

test('E1.85: a denial below the mod is passed back unchanged', async ($, on) => {
  on('tool.call', { tool: 'Write' }, () => ({ deny: 'denied by another guard' }))
  const { seen, calls } = workers(on)
  seen.next = assigned('alpha', ['src/new.ts'])
  const result = await $.agent.spawn(spawn('alpha'))
  expect((await $.tool.call(write('src/new.ts', result.agentId))).deny).toBe('denied by another guard')
  expect(calls).toEqual([])
})

test('E1.85: no grant while spawn is pending or when completion beats the spawn reply', async ($, on) => {
  on('agent.spawn', { subagentType: 'idd-worker' }, async () => {
    await $.tool.call(edit('src/a.ts', 'early'))
    await $.tool.call(write('src/a.ts', 'early'))
    await $.turn.complete({ ...TURN, agentId: 'early' })
    return { agentId: 'early', model: 'test' }
  })
  const { seen, calls } = workers(on)
  seen.next = assigned('alpha', ['src/a.ts'])
  expect((await $.agent.spawn(spawn('alpha', 'idd-worker'))).agentId).toBe('early')
  await $.tool.call(edit('src/a.ts', 'early'))
  await $.tool.call(write('src/a.ts', 'early'))
  expect(calls).toEqual([])
})

test('E1.85: a failed retirement write never reopens a completed worker or stops its peer', async ($, on) => {
  on('state.set', { plugin: PLUGIN, key: 'worker' }, ($, e, next) => e.value === null ? { deny: 'unavailable' } : next(e))
  const { seen, calls } = workers(on)
  seen.next = assigned('alpha', ['src/a.ts'])
  const first = await $.agent.spawn(spawn('alpha'))
  const peer = await $.agent.spawn(spawn('alpha'))
  await $.turn.complete({ ...TURN, agentId: first.agentId })
  await $.tool.call(edit('src/a.ts', first.agentId))
  await $.tool.call(write('src/a.ts', first.agentId))
  await $.tool.call(edit('src/a.ts', peer.agentId))
  expect(calls).toEqual(['src/a.ts'])
})
