import type { EngineInterface, Register } from 'claude-code'

import type { OspecWorkflowModBand } from '../types'

// The band above the prompt: one row per open IDD change, read from
// `ospec status --json`. Kept in the session's state, so a reload of the mod
// keeps it on screen.
const BAND = { plugin: 'ospec-workflow-mod', key: 'band' } as const
// The folder of the ospec-workflow plugin the session loaded, kept in the
// session's state, since a reload of this mod does not see it load again.
const ROOT = { plugin: 'ospec-workflow-mod', key: 'root' } as const
// The plugins as the session last loaded them, after every plugin.register
// hook has judged them: the engine's own value, with no folder.
const PLUGINS = { plugin: 'engine', key: 'plugins' } as const
const MAIN_PLUGIN = 'ospec-workflow'
const STATUS = ['ospec', 'status', '--json']
const STATUS_TIMEOUT_MS = 10_000
const MAX_ROWS = 3
// The notices of one read: up to four and, past four, three and one with the
// count of the rest, which so is never of one. The band and ospec status show
// the rest.
const MAX_NOTICES = 4
// A Bash command that runs the CLI: ospec, bin/ospec, ospec.cmd or
// scripts/ospec.js, alone or after a path.
const RUNS_OSPEC = /(?:^|[\s;&|(`])(?:[^\s;&|()`'"]*[\\/])?ospec(?:\.js|\.cmd)?(?=$|[\s;&|)`])/

type Change = { change: string; risk?: string; pending: string[]; gates: string[]; failing: string[] }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// A text the band and the notices may show: an id as ospec writes them
// (changes, levels, obligations, gates and checks), letters, digits, `_` and
// `-`. A state.yaml comes with the repository, and the terminal would act on
// an escape sequence in it, or reorder the line on a bidi mark.
function isShown(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]+$/.test(value)
}

function texts(value: unknown): string[] {
  return Array.isArray(value) ? value.filter(isShown) : []
}

// The open changes of a status, by id, or null when it cannot be read. The
// JSON of status leaves out empty fields, `changes` included.
function openChanges(stdout: string): Change[] | null {
  let status: unknown
  try {
    status = JSON.parse(stdout)
  } catch {
    return null
  }
  if (!isRecord(status) || status.ok !== true) return null
  const listed = status.changes ?? []
  if (!Array.isArray(listed)) return null
  const changes: Change[] = []
  for (const entry of listed) {
    if (!isRecord(entry) || !isShown(entry.change) || entry.status !== 'open') continue
    const risk = isRecord(entry.risk) && isShown(entry.risk.level) ? entry.risk.level : undefined
    const pending = isRecord(entry.obligations) ? texts(entry.obligations.pending) : []
    changes.push({ change: entry.change, risk, pending, gates: texts(entry.open_gates), failing: texts(entry.failing_checks) })
  }
  return changes.sort((left, right) => (left.change < right.change ? -1 : left.change > right.change ? 1 : 0))
}

function row({ change, risk, pending, gates, failing }: Change): string {
  const parts = ['ospec', change]
  if (risk) parts.push(`risk ${risk}`)
  if (pending.length > 0) parts.push(`pending ${pending.join(', ')}`)
  if (gates.length > 0) parts.push(`gate ${gates.join(', ')}`)
  if (failing.length > 0) parts.push(`failing ${failing.join(', ')}`)
  return parts.join(' · ')
}

function rows(changes: Change[]): OspecWorkflowModBand {
  const shown = changes.slice(0, MAX_ROWS).map(row)
  return changes.length > MAX_ROWS ? [...shown, `+${changes.length - MAX_ROWS} more`] : shown
}

// What deserves a notice, by key: each open gate and each failing check.
function notices(changes: Change[]): Map<string, string> {
  const found = new Map<string, string>()
  for (const { change, gates, failing } of changes) {
    for (const gate of gates) found.set(`gate\u0000${change}\u0000${gate}`, `ospec: gate ${gate} open on ${change}`)
    for (const check of failing) found.set(`check\u0000${change}\u0000${check}`, `ospec: check ${check} failed on ${change}`)
  }
  return found
}

// A native notification, or a toast where none is sent (Desktop, VS Code).
async function notify($: EngineInterface, text: string): Promise<void> {
  try {
    if ((await $.ui.notify(text)).isSent) return
  } catch {
    // A refused or failed notification falls back to the toast.
  }
  $.ui.toast(text)
}

// What the mod keeps of this load: what was open or failing at the last
// readable status, null until the first one, which is the base and gives no
// notice since the band shows it; and the read under way, with whether
// another was asked for meanwhile. register starts it anew at each load.
const memory: { known: Set<string> | null; reading: Promise<void> | null; again: boolean } = { known: null, reading: null, again: false }

// Whether the session still has ospec-workflow loaded and on, by the engine's
// list, which holds the final verdict of every plugin.register hook: also of
// a judge above the mod that refuses it at a reload without calling next(e),
// which the mod's own hook never hears. The list gives no folder (see the
// plugin.register hook). A list the host does not serve, or a read a mod above
// refuses, counts as not loaded.
async function isLoaded($: EngineInterface): Promise<boolean> {
  try {
    const { value: plugins } = await $.state.get(PLUGINS)
    return Array.isArray(plugins) && plugins.some(plugin => plugin.name === MAIN_PLUGIN && plugin.state === 'enabled')
  } catch {
    return false
  }
}

// The status from the ospec of the PATH and, when that one cannot run, from
// the ospec-workflow plugin by node, as its bin/ospec runs it, while the
// session has it loaded: the Bash tool gets that bin/ at the end of its PATH,
// the processes of a mod do not. The folder kept stays for a later read.
async function readStatus($: EngineInterface): Promise<string> {
  try {
    return (await $.process.run(STATUS, { timeoutMs: STATUS_TIMEOUT_MS })).stdout
  } catch (error) {
    const { value: root } = await $.state.get(ROOT)
    if (!root || !(await isLoaded($))) throw error
    return (await $.process.run(['node', `${root}/scripts/ospec.js`, ...STATUS.slice(1)], { timeoutMs: STATUS_TIMEOUT_MS })).stdout
  }
}

async function read($: EngineInterface): Promise<void> {
  let changes: Change[] | null = null
  try {
    changes = openChanges(await readStatus($))
  } catch {
    // No ospec to run, or one slower than the limit: no band.
  }
  await $.state.set(BAND, changes ? rows(changes) : [])
  if (!changes) return
  const found = notices(changes)
  const { known } = memory
  if (known) {
    const fresh = [...found].filter(([key]) => !known.has(key)).map(([, text]) => text)
    const shown = fresh.length > MAX_NOTICES ? fresh.slice(0, MAX_NOTICES - 1) : fresh
    for (const text of shown) await notify($, text)
    if (shown.length < fresh.length) await notify($, `ospec: ${fresh.length - shown.length} more gates opened or checks failed`)
  }
  memory.known = new Set(found.keys())
}

// One read at a time: a request while one runs reads once more after it.
function refresh($: EngineInterface): Promise<void> {
  if (memory.reading) {
    memory.again = true
    return memory.reading
  }
  const reading = (async () => {
    do {
      memory.again = false
      try {
        await read($)
      } catch {
        // A failed read leaves the band as the last write left it.
      }
    } while (memory.again)
  })().finally(() => {
    if (memory.reading === reading) memory.reading = null
  })
  memory.reading = reading
  return reading
}

// OSPEC_CLAUDE_MOD marks every process the session starts after it, so
// `ospec doctor` run from the session sees the mod active. Its value is the
// version of this plugin, read from its manifest. ospec works the same without
// the mark or the band, and the engine keeps a failing hook from stopping the
// session.
export const register: Register = on => {
  memory.known = null
  memory.reading = null
  memory.again = false

  // Only watches: every plugin loads as it would without this hook. The
  // folder counts once the plugins beneath have admitted ospec-workflow; one
  // they refuse starts nothing of its own, so its registration, at a load or
  // a reload, takes back the folder kept before and the mod runs nothing of it.
  // A judge above the mod is not seen here: one that refuses after its own
  // next(e), or without calling it at a reload, leaves the folder kept, and
  // isLoaded keeps the mod from running it while the engine does not list
  // ospec-workflow on. The engine's list names no folder: a copy from another
  // folder that such a judge admits without next(e) passes for the one kept.
  on('plugin.register', async ($, e, next) => {
    const verdict = await next(e)
    if (e.name === MAIN_PLUGIN) {
      try {
        await $.state.set(ROOT, verdict.allow && e.root && e.root !== 'builtin' ? e.root : '')
      } catch {
        // Without the folder only the ospec of the PATH runs.
      }
    }
    return verdict
  })

  on('session.start', async ($, e, next) => {
    let version = 'unknown'
    try {
      const manifest = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)) as { version?: unknown }
      if (typeof manifest.version === 'string' && manifest.version) version = manifest.version
    } catch {
      // Without a readable version the mark still says the mod is active.
    }
    await $.env.set('OSPEC_CLAUDE_MOD', version)
    void refresh($)
    return next(e)
  })

  // After a Bash call that runs the CLI, in the main thread or a subagent. The
  // result goes back as the tool gave it, without waiting for the read.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const result = await next(e)
    if (typeof e.command === 'string' && RUNS_OSPEC.test(e.command)) void refresh($)
    return result
  })

  // At the end of every turn, for the commands the mod does not see.
  on('turn.complete', async ($, e, next) => {
    void refresh($)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { value } = await $.state.get(BAND)
    if (!value || value.length === 0) return next(e)
    const { Box, Text } = $.ui.resolve(e)
    return h(Box, { flexDirection: 'column' }, ...value.map(line => h(Text, { wrap: 'truncate-end' }, line)))
  })
}
