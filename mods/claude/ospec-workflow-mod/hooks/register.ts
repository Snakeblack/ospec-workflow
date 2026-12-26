import type { EngineInterface, Register } from 'claude-code'

import type { Assignment, OspecWorkflowModBand, Taken } from '../types'

// The band above the prompt: one row per open IDD change, read from
// `ospec status --json`. Kept in the session's state, so a reload of the mod
// keeps it on screen.
const BAND = { plugin: 'ospec-workflow-mod', key: 'band' } as const
const TAKEN = { plugin: 'ospec-workflow-mod', key: 'taken' } as const
// The folder of the ospec-workflow plugin the session loaded, kept in the
// session's state, since a reload of this mod does not see it load again.
const ROOT = { plugin: 'ospec-workflow-mod', key: 'root' } as const
// What a folder of the plugin may not hold to be run by node (see runOspec):
// a character cmd.exe reads again when a batch file forwards %*, and any
// control character, tab and line break included.
const REREAD = /[&|<>^%"!()\p{Cc}]/u
// The plugins as the session last loaded them, after every plugin.register
// hook has judged them: the engine's own value, with no folder.
const PLUGINS = { plugin: 'engine', key: 'plugins' } as const
const MAIN_PLUGIN = 'ospec-workflow'
const STATUS = ['status', '--json']
const OSPEC_TIMEOUT_MS = 10_000
const MAX_ROWS = 3
// The notices of one read: up to four and, past four, three and one with the
// count of the rest, which so is never of one. The band and ospec status show
// the rest.
const MAX_NOTICES = 4
// A Bash command that runs the CLI: ospec, bin/ospec, ospec.cmd or
// scripts/ospec.js, alone or after a path.
const RUNS_OSPEC = /(?:^|[\s;&|(`])(?:[^\s;&|()`'"]*[\\/])?ospec(?:\.js|\.cmd)?(?=$|[\s;&|)`])/
// Each change a command names: the dialog asks only about those (E1.159).
const CHANGE_ARG = /(?:^|\s)--change(?:=|\s+)["']?([^\s"';&|()`]+)/g

// The dialog on a gate (E1.82). The CLI takes the source user-dialog only
// under OSPEC_GATE_DIALOG=1, which goes in the environment of the mod's own
// reads and write alone: $.env.set would hand it to the agent's Bash too.
const DIALOG_SOURCE = 'user-dialog'
const DIALOG_MARK = { OSPEC_GATE_DIALOG: '1' }
// The mod runtime has no WebCrypto key generation. Use a fixed system
// executable with a clean environment. Key material travels only between
// the mod and this helper, never to the project CLI or the shell.
const KEY_PROGRAM = `
const crypto = require('node:crypto')
const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519')
console.log(JSON.stringify({
  pin: publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
  secret: privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64')
}))`
const SIGN_PROGRAM = `
const crypto = require('node:crypto')
const { secret, data } = JSON.parse(require('node:fs').readFileSync(0, 'utf8'))
const key = crypto.createPrivateKey({ key: Buffer.from(secret, 'base64'), type: 'pkcs8', format: 'der' })
console.log(crypto.sign(null, Buffer.from(data), key).toString('base64'))`
type Pair = { pin: string; secret: string }
let pairing: Promise<Pair | null> | null = null

async function helper($: EngineInterface, program: string, stdin: string): Promise<string> {
  const result = await $.process.run(['/usr/bin/env', '-i', '/usr/bin/node', '-e', program], { stdin, timeoutMs: OSPEC_TIMEOUT_MS })
  return result.exitCode === 0 ? result.stdout.trim() : ''
}

async function newPair($: EngineInterface): Promise<Pair | null> {
  try {
    const pair = JSON.parse(await helper($, KEY_PROGRAM, ''))
    if (typeof pair.pin === 'string' && /^[A-Za-z0-9+/]{59}=$/.test(pair.pin) && typeof pair.secret === 'string') return pair
  } catch {
    // No trusted helper on this host. Leave the gate to the chat.
  }
  return null
}

const CHANGED = 'the gate changed while the dialog was open'
// The gates whose questions the user answers in their own words, each with
// the options the agent gave it, the recommended one first (E1.158).
// Resolving any other gate approves what it asks, so only the option that
// approves it does.
const ANSWERED_GATES = new Set(['open-facts', 'user-decision'])
// The gates whose questions are asked one by one: the open facts, the agent's
// question and each removed line of a refactor. The questions of base-moved
// are the lines of the move, shown in its one dialog.
const ITEM_GATES = new Set(['open-facts', 'user-decision', 'contract-removal'])
const HEADER_MAX = 12
// The words of the dialog itself, in the language of the session's settings:
// Spanish when it names it, else English. The questions and options of
// open-facts and user-decision are the agent's, in the user's language
// (E1.158). Each approval gate asks its own question with two options whose
// labels say what each means: the first approves what the gate asks, the only
// one that resolves it, and the second leaves it for the chat. A gate this
// table does not know stays for the chat.
type Approval = { question: string; approve: string; decline: string }
type Words = { recommended: string; supersededBy: string; approvals: ReadonlyMap<string, Approval> }
const WORDS: Record<'en' | 'es', Words> = {
  en: {
    recommended: '(Recommended)',
    supersededBy: 'superseded by',
    approvals: new Map([
      ['abandon', { question: 'Abandon this change? It is archived as it is, without checks, reviews or a changelog entry, and the working tree stays as it is.', approve: 'Abandon: archive it as it is', decline: 'Keep it: the change goes on' }],
      ['kind-change', { question: 'This bug became a feature, which withdraws its reproduction test (repro-test). Approve the new kind?', approve: 'Feature: drop the repro test', decline: 'Bug: keep the repro test' }],
      ['adr-amend-or-contradict', { question: 'This change amends or contradicts an ADR. Approve the amendment?', approve: 'Approve: amend the ADR', decline: 'Reject: the ADR stays as it is' }],
      ['irreversible-operation', { question: 'This operation is destructive or irreversible. Approve it?', approve: 'Approve: run the operation', decline: 'Reject: do not run it' }],
      ['review-limit', { question: 'The trust reviews of this change are used up. Authorize one more trust review?', approve: 'Authorize: one more review', decline: 'Refuse: no more reviews' }],
      ['checks-changed', { question: "The checks or the ceremony settings (strict_tdd, impact, contracts) in idd/config.yaml differ from the change's base. Approve them for this change?", approve: 'Approve: check with them', decline: 'Reject: do not run them' }],
      ['contract-removal', { question: 'This refactor removes a documentation line that reads like a contract (an HTTP route or a selector). Does it state a contract: a route, request, response or published API?', approve: 'Not a contract: stays a refactor', decline: 'A contract: raise the kind' }],
      ['base-moved', { question: 'The base of this change moves to a later commit, so the commits in between and the paths they change leave its diff. Do they all belong to other changes?', approve: 'Other changes: move the base', decline: "Some are this one's: keep it" }],
    ]),
  },
  es: {
    recommended: '(recomendada)',
    supersededBy: 'sustituido por',
    approvals: new Map([
      ['abandon', { question: '¿Abandonar este cambio? Se archiva tal como está, sin checks, revisiones ni entrada en el changelog, y el árbol de trabajo queda como está.', approve: 'Abandonar: se archiva como está', decline: 'Seguir: el cambio continúa' }],
      ['kind-change', { question: 'Este bug pasó a ser una feature, lo que retira su test de reproducción (repro-test). ¿Apruebas el tipo nuevo?', approve: 'Feature: sin test de reproducción', decline: 'Bug: con test de reproducción' }],
      ['adr-amend-or-contradict', { question: 'Este cambio enmienda o contradice un ADR. ¿Apruebas la enmienda?', approve: 'Apruebo: se enmienda el ADR', decline: 'No la apruebo: el ADR sigue igual' }],
      ['irreversible-operation', { question: 'Esta operación es destructiva o irreversible. ¿La apruebas?', approve: 'Apruebo: se hace la operación', decline: 'No la apruebo: no se hace' }],
      ['review-limit', { question: 'Las revisiones de confianza de este cambio se han agotado. ¿Autorizas una revisión de confianza más?', approve: 'Autorizo: una revisión más', decline: 'No autorizo: ninguna más' }],
      ['checks-changed', { question: 'Los checks o los ajustes de ceremonia (strict_tdd, impact, contracts) de idd/config.yaml difieren de la base del cambio. ¿Los apruebas para este cambio?', approve: 'Apruebo: se comprueba con ellos', decline: 'No los apruebo: no se ejecutan' }],
      ['contract-removal', { question: 'Este refactor quita una línea de documentación que parece un contrato (una ruta HTTP o un selector). ¿Declara un contrato: una ruta, una petición, una respuesta o una API publicada?', approve: 'No es contrato: sigue como refactor', decline: 'Es contrato: subo el tipo' }],
      ['base-moved', { question: 'La base de este cambio pasa a un commit posterior, así que los commits intermedios y las rutas que cambian salen de su diff. ¿Son todos de otros cambios?', approve: 'De otros cambios: muevo la base', decline: 'Alguno es de este: no la muevo' }],
    ]),
  },
}
const SPANISH = /^(?:es(?:[-_][a-z]+)?|spanish|espanol|castellano)\b/
// A gate a question of which has no options: it stays for the chat, and the
// model is told to give them (E1.158).
const UNOPTIONED = 'unoptioned'
// What the dialog never shows: a control character other than a tab or a
// line break, a format character (bidi and zero-width marks, tags), a lone
// surrogate, a line or paragraph separator and any default-ignorable code
// point, so the answer holds no text the user did not see. A state.yaml comes
// with the repository, and the terminal would act on an escape sequence in it.
const UNSHOWN = /(?![\t\n])[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u

type Change = { change: string; risk?: string; pending: string[]; gates: string[]; failing: string[]; decision?: Decision | null }
// A readable status: its open changes and the ids of those on which a gate
// opened since the read before it.
type Read = { changes: Change[]; opened: Set<string> }
type Notice = { text: string; change: string; gate?: string }
// An option of a question: what the user picks and why it fits.
type Option = { label: string; why: string }
type Offered = { question: string; options: Option[] }
// What `ospec next` asks of a change: its first open gate, with the options of
// each question it asks for the user's words.
type Decision = { binding: string; pin: string | null; gate: string; question: string; reason?: string; questions: string[]; supersededBy?: string; options: Offered[] }
// One question of the dialog: what it shows, its options with the why of each
// by the label it shows, and the line an answer records, or null when the
// answer resolves nothing: an approval the user did not give.
type Dialog = { prompt: string; options: string[]; whys: Map<string, string>; line: (answer: string) => string | null }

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
    // Older versions supply the decision only through next.
    const decision = entry.pause ? null : 'pending_decision' in entry || 'dialog' in entry ? decisionOf(entry) : undefined
    changes.push({ change: entry.change, risk, pending, gates: texts(entry.open_gates), failing: texts(entry.failing_checks), decision })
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
function notices(changes: Change[]): Map<string, Notice> {
  const found = new Map<string, Notice>()
  for (const { change, gates, failing } of changes) {
    for (const gate of gates) found.set(`gate\u0000${change}\u0000${gate}`, { text: `ospec: gate ${gate} open on ${change}`, change, gate })
    for (const check of failing) found.set(`check\u0000${change}\u0000${check}`, { text: `ospec: check ${check} failed on ${change}`, change })
  }
  return found
}

// The same decision and binding on a marked status entry and on next.
function decisionOf(next: Record<string, unknown>): Decision | null {
  if (!isRecord(next.pending_decision)) return null
  const { gate, question, reason, questions = [], superseded_by: supersededBy, options = [] } = next.pending_decision
  if (!isShown(gate) || typeof question !== 'string') return null
  if (reason !== undefined && typeof reason !== 'string') return null
  if (supersededBy !== undefined && !isShown(supersededBy)) return null
  if (!Array.isArray(questions) || !questions.every(item => typeof item === 'string')) return null
  if (!Array.isArray(options)) return null
  const offered: Offered[] = []
  for (const entry of options) {
    if (!isRecord(entry) || typeof entry.question !== 'string' || !Array.isArray(entry.options)) return null
    const listed: Option[] = []
    for (const option of entry.options) {
      if (!isRecord(option) || typeof option.label !== 'string' || typeof option.why !== 'string') return null
      listed.push({ label: option.label, why: option.why })
    }
    offered.push({ question: entry.question, options: listed })
  }
  if (!isRecord(next.dialog) || typeof next.dialog.binding !== 'string' || !/^[a-f0-9]{64}$/.test(next.dialog.binding)) return null
  const pin = typeof next.dialog.key === 'string' ? next.dialog.key : null
  return { binding: next.dialog.binding, pin, gate, question, reason, questions, supersededBy, options: offered }
}

// What the dialog shows of a gate, as record gate --stdin takes it: the CLI
// records the answer only while the gate still shows the same. The options
// follow only on a gate that has them, so on one without them a mod and a
// CLI of v2.214.0 and later agree (E1.158).
function shownOf(decision: Decision): string {
  const shown: unknown[] = [decision.gate, decision.question, decision.reason ?? null, decision.questions, decision.supersededBy ?? null]
  return JSON.stringify(decision.options.length > 0 ? [...shown, decision.options] : shown)
}

// Whether the dialog shows every text of its questions as they are.
function shows(dialogs: Dialog[]): boolean {
  const texts = dialogs.flatMap(({ prompt, options, whys }) => [prompt, ...options, ...whys.values()])
  return dialogs.length > 0 && texts.every(text => !UNSHOWN.test(text))
}

// The questions of a gate's dialog; null when the gate stays for the chat
// unasked, for a text the dialog does not show or an approval gate it does
// not know; and UNOPTIONED when a question the user answers in their own
// words has no options (E1.158). Such a question shows only its text, the
// agent's, under the chip `ospec 2/7`, and offers its options, the
// recommended one first and marked, each with its why as its description: the
// one picked is recorded as `label: why`, and a text typed under Other as it
// is. An approval shows the change, the gate, its question in the session's
// language and what it approves, and offers the option that approves it,
// recorded as the answer to that question or item, and the one that does not.
function dialogsOf(change: string, decision: Decision, words: Words): Dialog[] | typeof UNOPTIONED | null {
  if (ANSWERED_GATES.has(decision.gate)) {
    const offered = new Map(decision.options.map(entry => [entry.question, entry.options]))
    if (!decision.questions.every(asked => offered.has(asked))) return UNOPTIONED
    const dialogs = decision.questions.map(asked => {
      const options = offered.get(asked) ?? []
      const labels = options.map(({ label }, index) => (index === 0 ? `${label} ${words.recommended}` : label))
      // The recommendation is presentation only. Never shadow a real choice.
      while (labels.slice(1).includes(labels[0])) labels[0] = '1. ' + labels[0]
      const picked = new Map<string, Option>()
      options.forEach((option, index) => {
        picked.set(option.label, option)
        picked.set(labels[index], option)
      })
      const line = (answer: string) => {
        const option = picked.get(answer)
        return `${asked} → ${option ? `${option.label}: ${option.why}` : answer}`
      }
      return { prompt: asked, options: labels, whys: new Map(options.map(({ why }, index) => [labels[index], why])), line }
    })
    return shows(dialogs) ? dialogs : null
  }
  const approval = words.approvals.get(decision.gate)
  if (!approval) return null
  const head = `ospec · ${change} · ${decision.gate}`
  const ask = (asked: string, lines: string[]): Dialog => ({
    prompt: [head, approval.question, ...lines].join('\n'),
    options: [approval.approve, approval.decline],
    whys: new Map(),
    line: (answer: string) => (answer === approval.approve ? `${asked} → ${answer}` : null),
  })
  const shown = ITEM_GATES.has(decision.gate)
    ? decision.questions.map(item => ask(item, [item]))
    : [ask(approval.question, [...(decision.reason ? [decision.reason] : []), ...decision.questions, ...(decision.supersededBy ? [`${words.supersededBy} ${decision.supersededBy}`] : [])])]
  return shows(shown) ? shown : null
}

// The words of the dialog in the language of the session's settings; English
// where the host serves none.
async function wordsOf($: EngineInterface): Promise<Words> {
  try {
    const language: unknown = await $.settings.read({ key: 'language' })
    if (typeof language === 'string' && SPANISH.test(language.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase())) return WORDS.es
  } catch {
    // A host that serves no settings asks in English.
  }
  return WORDS.en
}

// The chip of the i-th question of n: `ospec 2/7`, or `ospec` alone.
function header(index: number, count: number): string {
  const numbered = `ospec ${index + 1}/${count}`
  return count > 1 && numbered.length <= HEADER_MAX ? numbered : 'ospec'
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
// notice since the band shows it; the read under way, with whether another
// was asked for meanwhile; whether session.start said the session is
// interactive; each gate the dialog took, by its change and what it showed,
// while it stays open, so it is asked once (E1.159); and each question the
// dialog asks, with the why of each of its options by the label it shows and
// whether the engine's AskUserQuestion call gave the user's answer to it, null
// until heard. register starts it anew at each load.
const memory: {
  known: Set<string> | null
  reading: Promise<Read | null> | null
  again: boolean
  interactive: boolean | null
  taken: Map<string, Taken>
  asked: Map<string, { whys: Map<string, string>; byUser: boolean | null }>
} = { known: null, reading: null, again: false, interactive: null, taken: new Map(), asked: new Map() }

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

// The output of the ospec of the PATH and, when that one cannot run, of the
// ospec-workflow plugin by node, as its bin/ospec runs it, while the session
// has it loaded: the Bash tool gets that bin/ at the end of its PATH, the
// processes of a mod do not. The folder kept stays for a later run. The
// folder goes in the arguments of node, and a node on the PATH may be a batch
// file (a shim of a version manager) whose cmd.exe reads them again when it
// forwards %*: a folder with & | < > ^ % " or !, with ( or ) for a shim that
// forwards it inside an IF ( ... ) block, or with a control character, which
// cuts its line, would break the call or run another command, so it is never
// run, on any platform, and the error of the ospec of the PATH stands. `env`
// goes on top of the environment of the process, and `stdin` to its standard
// input.
async function runOspec($: EngineInterface, args: string[], extra: { cwd?: string; env?: Record<string, string>; stdin?: string } = {}): Promise<{ exitCode: number; stdout: string; isStdoutTruncated?: boolean }> {
  const init = { ...extra, timeoutMs: OSPEC_TIMEOUT_MS }
  try {
    return await $.process.run(['ospec', ...args], init)
  } catch (error) {
    const { value: root } = await $.state.get(ROOT)
    if (!root || REREAD.test(root) || !(await isLoaded($))) throw error
    return await $.process.run(['node', `${root}/scripts/ospec.js`, ...args], init)
  }
}

// One entry per agent, independent of concurrent spawns and mod reloads.
// A finished worker keeps a refusal, never a reusable grant.
const WORKER = { plugin: 'ospec-workflow-mod', key: 'worker' } as const
const WORKER_TYPES = ['idd-worker', 'ospec-workflow:idd-worker']
const REVIEW_TYPES = ['review-trust', 'review-correction', 'ospec-workflow:review-trust', 'ospec-workflow:review-correction']
const NO_UNIT = 'ospec: cannot verify this idd-worker unit. Return control to the main thread to check the assignment.'
const OUTSIDE = 'ospec: file outside this idd-worker unit. Check worker.paths or return control to the main thread.'
const CHANGE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function canonicalFile(file: unknown): file is string {
  return typeof file === 'string' && !/[\\:\p{Cc}]/u.test(file)
    && file.split('/').every(part => part !== '' && part !== '.' && part !== '..')
}

// The same read supplies the worker's grant and the optional context. Only
// the grant is kept in session state.
async function assignment($: EngineInterface, change: string, cwd: string) {
  if (typeof change !== 'string' || !CHANGE_ID.test(change) || !cwd) return null
  const result = await runOspec($, ['next', '--change', change, '--json'], { cwd })
  if (result.exitCode !== 0 || result.isStdoutTruncated) return null
  const next: unknown = JSON.parse(result.stdout)
  if (!isRecord(next) || next.ok !== true || next.command !== 'next' || next.change !== change
      || next.status !== 'open' || !isRecord(next.worker)) return null
  const { unit, paths } = next.worker
  if (typeof unit !== 'number' || !Number.isSafeInteger(unit) || unit < 1
      || !Array.isArray(paths) || !paths.length || !paths.every(canonicalFile) || new Set(paths).size !== paths.length) return null
  return { held: { change, cwd, unit, paths }, view: next }
}

// Keep the request and all answers at their source. A change without a
// living document can still have an original request in its IDD state.
function reference(change: string, context: Record<string, unknown>): string | null {
  const { has_request: request, request_log: log } = context
  if (typeof request !== 'boolean') return null
  if (log === undefined) return request ? `idd/${change}/state.yaml, intent.request` : ''
  if (!isRecord(log) || log.path !== `idd/${change}/change.md` || log.section !== 'Request and answers'
      || typeof log.entries !== 'number' || !Number.isSafeInteger(log.entries) || log.entries < 1) return null
  const count = log.entries - Number(request)
  const entries = request ? ['Request'] : []
  if (count) entries.push(count === 1 ? 'Answer 1' : `Answer 1 to Answer ${count}`)
  return `${log.path}, ${log.section} (${entries.join(', ')})`
}

function brief(view: Record<string, unknown>, held?: Assignment): string {
  const { change, spawn_context: context } = view
  if (typeof change !== 'string' || !CHANGE_ID.test(change) || !isRecord(context)) return ''
  const ref = reference(change, context)
  const { paths = [] } = held ?? context
  if (ref === null || !Array.isArray(paths) || !paths.every(path => canonicalFile(path) && !UNSHOWN.test(path))) return ''
  const { pending_obligations: pending = [], obligations } = view
  const ids = held
    ? Array.isArray(pending) && pending.map(item => isRecord(item) && item.id)
    : isRecord(obligations) && obligations.pending
  if (!Array.isArray(ids) || !ids.every(isShown)) return ''
  const scope = held ? `unit ${held.unit} (edit only these paths)` : 'plan (read-only context, keep the original review scope)'
  return [
    '', '', `ospec IDD change ${change}`,
    `Pending obligations: ${ids.join(', ') || 'none'}`,
    `R5 ${scope}: ${JSON.stringify(paths)}`,
    ...(ref ? [`Literal references: ${ref}`] : []),
  ].join('\n')
}

// The IDD request can be embedded in a longer prompt. Resolve its digest
// against all open changes in one snapshot, never by order or a path hint.
async function reviewBrief($: EngineInterface, role: string, prompt: string, directory?: string): Promise<string> {
  const field = /\brequest_digest["']?(?:\s*[:=]\s*|\s+)["']?(sha256:[a-f0-9]{64})(?=$|["'\s,}])/g
  const digests = new Set([...prompt.matchAll(field)].map(match => match[1]))
  if (digests.size !== 1) return ''
  const cwd = directory ?? await $.session.cwd()
  if (!cwd) return ''
  const result = await runOspec($, STATUS, { cwd })
  if (result.exitCode !== 0 || result.isStdoutTruncated) return ''
  const status: unknown = JSON.parse(result.stdout)
  if (!isRecord(status) || status.ok !== true || status.command !== 'status' || !Array.isArray(status.changes)) return ''
  const matches = status.changes.filter(entry => {
    if (!isRecord(entry) || entry.status !== 'open' || !isRecord(entry.execution_diagnostic)) return false
    const { operation, request_digest, pending } = entry.execution_diagnostic
    return operation === role && pending === true && typeof request_digest === 'string' && digests.has(request_digest)
  })
  return matches.length === 1 ? brief(matches[0]) : ''
}

// Match the spelling AND the filesystem destination. For a new Write only
// ENOENT lets us try the parent. A dangling link, an unreadable directory or
// a missing realPath is not a missing file.
async function insideUnit($: EngineInterface, held: Assignment, path: string, create: boolean): Promise<boolean> {
  if (!path || path.startsWith('~') || /[\p{Cc}]/u.test(path)) return false
  const { cwd, change, paths, unit } = held
  if (await $.session.cwd() !== cwd) return false
  const windows = /^[A-Za-z]:[\\/]/.test(cwd)
  const slash = (value: string) => windows ? value.replace(/\\/g, '/') : value
  const folder = slash(cwd).replace(/\/$/, '') + '/'
  const name = slash(path)
  const file = (name.startsWith(folder) ? name.slice(folder.length) : name).replace(/^\.\//, '')
  if (!canonicalFile(file) || !paths.includes(file)) return false
  const active = (await assignment($, change, cwd))?.held
  if (!active || active.unit !== unit || active.paths.length !== paths.length
      || !active.paths.every((path, i) => path === paths[i])) return false
  const root = await $.fs.stat(cwd, { resolve: true })
  if (!root.realPath || root.kind !== 'dir') return false
  const real = slash(root.realPath).replace(/\/$/, '') + '/'
  let relative = file
  for (;;) {
    const stat = await $.fs.stat(folder + relative, { resolve: true }).catch(error => {
      if (create && / failed: ENOENT$/.test(error.message)) return null
      throw error
    })
    if (stat) return !stat.isLink && stat.kind === (relative === file ? 'file' : 'dir')
      && !!stat.realPath && slash(stat.realPath) === real + relative
    const cut = relative.lastIndexOf('/')
    if (cut < 0) return true
    relative = relative.slice(0, cut)
  }
}

// Reads the status, draws the band, gives the notices of what opened or
// started failing since the last readable status, none at the base, forgets
// each gate taken that is no longer open, so one that opens again is asked
// again, and returns the open changes with the ids of those on which a gate
// opened since, or null when the status cannot be read.
async function read($: EngineInterface): Promise<Read | null> {
  let changes: Change[] | null = null
  try {
    changes = openChanges((await runOspec($, STATUS, { env: DIALOG_MARK })).stdout)
  } catch {
    // No ospec to run, or one slower than the limit: no band.
  }
  await $.state.set(BAND, changes ? rows(changes) : [])
  if (!changes) return null
  const found = notices(changes)
  const { known } = memory
  if (!known) {
    try {
      const { value } = await $.state.get(TAKEN)
      if (Array.isArray(value)) for (const item of value) {
        if (item && isShown(item.change) && isShown(item.gate) && typeof item.shown === 'string') {
          memory.taken.set(`gate\u0000${item.change}\u0000${item.gate}`, item)
        }
      }
    } catch {
      // Session state unavailable: keep the in-memory guard for this load.
    }
  }
  const opened = new Set<string>()
  if (known) {
    const fresh = [...found].filter(([key]) => !known.has(key)).map(([, notice]) => notice)
    const shown = fresh.length > MAX_NOTICES ? fresh.slice(0, MAX_NOTICES - 1) : fresh
    for (const { text } of shown) await notify($, text)
    if (shown.length < fresh.length) await notify($, `ospec: ${fresh.length - shown.length} more gates opened or checks failed`)
    for (const { change, gate } of fresh) if (gate) opened.add(change)
  }
  memory.known = new Set(found.keys())
  const before = memory.taken.size
  for (const key of memory.taken.keys()) if (!found.has(key)) memory.taken.delete(key)
  if (before !== memory.taken.size) await saveTaken($)
  return { changes, opened }
}

async function saveTaken($: EngineInterface) {
  // Neither answers nor pairing material survive a reload.
  await $.state.set(TAKEN, [...memory.taken.values()]).catch(() => {})
}

// One read at a time: a request while one runs reads once more after it. It
// resolves with the open changes of its last readable status and the ids of
// those on which any of its reads found a gate newly open, or null.
function refresh($: EngineInterface): Promise<Read | null> {
  if (memory.reading) {
    memory.again = true
    return memory.reading
  }
  const reading = (async () => {
    let changes: Change[] | null = null
    const opened = new Set<string>()
    do {
      memory.again = false
      try {
        const got = await read($)
        if (got) {
          changes = got.changes
          for (const change of got.opened) opened.add(change)
        }
      } catch {
        // A failed read leaves the band as the last write left it.
      }
    } while (memory.again)
    return changes ? { changes, opened } : null
  })().finally(() => {
    if (memory.reading === reading) memory.reading = null
  })
  memory.reading = reading
  return reading
}

// Whether the session has a surface to ask on: none in a -p run, nor in the
// SDK until a surface attaches. Where $.session.surfaces cannot answer, the
// session is asked only when session.start said it is interactive.
async function canAsk($: EngineInterface): Promise<boolean> {
  try {
    return (await $.session.surfaces()).length > 0
  } catch {
    return memory.interactive === true
  }
}

async function readDecision($: EngineInterface, change: string): Promise<Decision | null> {
  try {
    const next: unknown = JSON.parse((await runOspec($, ['next', '--change', change, '--json'], { env: DIALOG_MARK })).stdout)
    return isRecord(next) && next.ok === true ? decisionOf(next) : null
  } catch {
    return null
  }
}

// Records the answer with the dialog's mark and what the dialog showed; null
// once ospec took it, else why not, with ospec's own words when it refused an
// answer of the user's that names none of a question's options (bare-yes-no,
// E1.158). Both hold free text, so they go on the standard input and the
// arguments hold only ids: a batch file on the way (bin/ospec.cmd on Windows,
// a shim of node) would read quotes, & and % again.
async function recordAnswer($: EngineInterface, change: string, gate: string, answer: string, shown: string, binding: string, pair: Pair): Promise<{ why: string; bare?: string } | null> {
  const args = ['record', 'gate', '--change', change, '--gate', gate, '--resolve', '--source', DIALOG_SOURCE, '--stdin', '--json']
  let stdout: string
  try {
    const data = JSON.stringify(['ospec-dialog-v1', binding, change, gate, shown, answer])
    const signature = await helper($, SIGN_PROGRAM, JSON.stringify({ secret: pair.secret, data }))
    if (!/^[A-Za-z0-9+/]{86}==$/.test(signature)) return { why: 'the session could not sign the answer' }
    stdout = (await runOspec($, args, { env: DIALOG_MARK, stdin: JSON.stringify({ answer, shown, signature }) })).stdout
  } catch {
    return { why: 'ospec did not run' }
  }
  let recorded: unknown
  try {
    recorded = JSON.parse(stdout)
  } catch {
    return { why: 'ospec did not answer in JSON' }
  }
  if (isRecord(recorded) && recorded.ok === true) return null
  const error: Record<string, unknown> = isRecord(recorded) && isRecord(recorded.error) ? recorded.error : {}
  const code = isShown(error.code) ? error.code : 'no code'
  if (code === 'gate-changed') return { why: CHANGED }
  const refused = `ospec refused it (${code})`
  return code === 'bare-yes-no' ? { why: refused, bare: typeof error.message === 'string' ? error.message : refused } : { why: refused }
}

// Asks the user each question of the gate next puts first on a change, and
// records the answers, one `question → answer` line each, with the source
// user-dialog. Returns what the model reads after the call's result, or null
// when the gate stays for the chat: the dialog closed, an answer the engine's
// dialog gave without the user, a gate that changed meanwhile or a record
// ospec refused, each with a notice. The model also reads an approval the user
// did not give, the answers ospec refused because one names none of its
// question's options (E1.158), with ospec's words on which, and a question
// left without options. The ambiguous intent is never asked: record intent
// takes it in text.
async function askGate($: EngineInterface, change: string, decision: Decision): Promise<string | null> {
  const { gate } = decision
  if (gate === 'ambiguous-intent') return null
  const dialogs = dialogsOf(change, decision, await wordsOf($))
  if (!dialogs) return null
  // Claim only after pairing, rechecking after the asynchronous reads.
  const key = `gate\u0000${change}\u0000${gate}`
  const shown = shownOf(decision)
  if (memory.taken.get(key)?.shown === shown) return null
  if (dialogs === UNOPTIONED) {
    memory.taken.set(key, { change, gate, shown })
    await saveTaken($)
    await notify($, `ospec: gate ${gate} on ${change} left for the chat: a question has no options`)
    return `ospec: gate ${gate} of ${change} asks a question without options, so the dialog of ospec-workflow-mod did not open: give each question its options, as ospec next --change ${change} says, and the dialog asks them; if it does not open, ask them in the chat.`
  }
  if (!pairing) pairing = newPair($)
  const pair = await pairing
  if (!pair || pair.pin !== decision.pin) {
    const why = pair ? `confirm this session key outside the agent: ${pair.pin}` : 'no session signing helper'
    await notify($, `ospec: gate ${gate} on ${change} left for the chat: ${why}`)
    return null
  }
  if (memory.taken.get(key)?.shown === shown) return null
  memory.taken.set(key, { change, gate, shown })
  await saveTaken($)
  const lines: string[] = []
  let why: string | null = null
  let declined: string | null = null
  for (const [index, { prompt, options, whys, line }] of dialogs.entries()) {
    memory.asked.set(prompt, { whys, byUser: null })
    const answer = await $.ui.ask(prompt, { options, header: header(index, dialogs.length) }).catch(() => null)
    const byUser = memory.asked.get(prompt)?.byUser === true
    memory.asked.delete(prompt)
    if (answer === null) why = 'the dialog was closed'
    else if (!byUser || answer.trim() === '') why = 'the dialog gave no answer of the user'
    else {
      const recorded = line(answer)
      if (recorded === null) {
        why = 'the user did not approve it'
        declined = answer
      } else lines.push(recorded)
    }
    if (why) break
  }
  if (!why) {
    const again = await readDecision($, change)
    if (!again || again.pin !== pair.pin || again.binding !== decision.binding || shownOf(decision) !== shownOf(again)) why = CHANGED
  }
  let bare: string | null = null
  if (!why) {
    const refused = await recordAnswer($, change, gate, lines.join('\n'), shownOf(decision), decision.binding, pair)
    why = refused?.why ?? null
    bare = refused?.bare ?? null
  }
  if (why) {
    await notify($, `ospec: gate ${gate} on ${change} left for the chat: ${why}`)
    if (bare !== null) {
      return [
        `ospec: ospec refused the answers the user gave to gate ${gate} of ${change} in the dialog of ospec-workflow-mod, so the mod recorded nothing: ${bare}. Their answers:`,
        ...lines,
        'The gate stays open: in the chat, ask again only the questions ospec names, each with its options, and once they reply, record those answers together with the others.',
      ].join('\n')
    }
    if (declined === null) return null
    return [
      `ospec: the user did not approve gate ${gate} of ${change} in the dialog of ospec-workflow-mod, so the mod recorded nothing. Their answer:`,
      declined,
      'The gate stays open: take up their answer in the chat, and record an answer only after they reply there.',
    ].join('\n')
  }
  return [
    `ospec: the user answered gate ${gate} of ${change} in the dialog of ospec-workflow-mod, and the mod recorded it with --source ${DIALOG_SOURCE}:`,
    ...lines,
    `The gate is resolved: run ospec next --change ${change} for the next step.`,
  ].join('\n')
}

// On each change the call names with --change, or without one on each change
// on which a gate newly opened, by id, the gate next puts first, once while it
// stays open and shows the same (E1.159): one open when the session started,
// one that opened behind another and one whose questions took their options
// since are asked too, and a change the call does not name is left alone. The
// gate is taken before it is asked, so two calls never ask it twice.
async function askGates($: EngineInterface, read: Read | null, named: Set<string>): Promise<string[]> {
  const recorded: string[] = []
  for (const { change, gates, decision: first } of read?.changes ?? []) {
    if (gates.length === 0 || !(named.size > 0 ? named : read!.opened).has(change)) continue
    const decision = first === undefined ? await readDecision($, change) : first
    if (!decision || decision.gate !== gates[0]) continue
    const said = await askGate($, change, decision)
    if (said) recorded.push(said)
  }
  return recorded
}

// OSPEC_CLAUDE_MOD marks every process the session starts after it, so
// `ospec doctor` run from the session sees the mod active. Its value is the
// version of this plugin, read from its manifest. ospec works the same without
// the mark or the band, and the engine keeps a failing hook from stopping the
// session.
export const register: Register = on => {
  pairing = null
  memory.known = null
  memory.reading = null
  memory.again = false
  memory.interactive = null
  memory.taken = new Map()
  memory.asked = new Map()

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
    memory.interactive = e.isInteractive === true
    void refresh($)
    return next(e)
  })

  // Keep identity and retirement independent of asynchronous session writes.
  const workers = new Set<string>()
  const finished = new Set<string>()
  let starting = 0

  // The IDD delegation contract gives the change id, never a list of grants.
  // Read before starting. The engine supplies the id only after next(e).
  on('agent.spawn', { subagentType: WORKER_TYPES }, async ($, e, next) => {
    const change = e.prompt.trim().replace(/^Build the IDD change /, '').replace(/\.$/, '')
    const current = await assignment($, change, e.cwd ?? await $.session.cwd())
    if (!current) return { deny: NO_UNIT }
    const { held, view } = current
    const extra = e.provider?.plugin === MAIN_PLUGIN ? brief(view, held) : ''
    starting++
    try {
      const result = await next(extra ? { ...e, prompt: e.prompt + extra } : e)
      const id = result.agentId
      if (id) {
        workers.add(id)
        if (!finished.has(id)) {
          const saved = await $.state.set({ ...WORKER, id }, held, { ifVersion: 0 }).catch(() => null)
          if (!saved?.isSet) finished.add(id)
        }
      }
      return result
    } finally {
      starting--
    }
  }).catch(($, e, next) => next.called ? next(e) : { deny: NO_UNIT })

  on('agent.spawn', { subagentType: REVIEW_TYPES }, async ($, e, next) => {
    if (e.provider?.plugin !== MAIN_PLUGIN) return next(e)
    const role = e.subagentType.replace(/^ospec-workflow:/, '')
    const extra = await reviewBrief($, role, e.prompt, e.cwd).catch(() => '')
    return next(extra ? { ...e, prompt: e.prompt + extra } : e)
  })

  on('tool.call', { tool: ['Edit', 'Write'] }, async ($, e, next) => {
    if (e.agentId === undefined) return next(e)
    const { value } = await $.state.get({ ...WORKER, id: e.agentId })
    const id = e.agentId
    if (!workers.has(id)) {
      const agent = (await $.agent.list()).find(item => item.id === id)
      if (value === undefined) {
        // Workflow loops have no list entry. During a spawn an unknown id may be its worker.
        return (agent ? WORKER_TYPES.includes(agent.type) : starting > 0) || workers.has(id) ? { deny: NO_UNIT } : next(e)
      }
      // On reload an old grant alone cannot prove the worker is still running.
      if (agent?.status !== 'running' || !WORKER_TYPES.includes(agent.type)) return { deny: NO_UNIT }
      workers.add(id)
    }
    if (!value || !Array.isArray(value.paths)) return { deny: NO_UNIT }
    if (finished.has(id) || !await insideUnit($, value, e.file_path, e.tool === 'Write')) return { deny: OUTSIDE }
    return finished.has(id) ? { deny: NO_UNIT } : next(e)
  }).catch(($, e, next) => next.called ? next(e) : { deny: NO_UNIT })

  // After a Bash call that runs the CLI, in the main thread or a subagent.
  // With a surface to ask on, the hook waits for the read and, before the
  // result goes back, asks the user about the gate next puts first on each
  // change the call names, or on one where a gate just opened, once per gate;
  // the result then carries, for the model, each answer the mod recorded.
  // Without a surface, or after a refused call, the result goes back as the
  // tool gave it, without waiting for the read.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const result = await next(e)
    if (typeof e.command !== 'string' || !RUNS_OSPEC.test(e.command)) return result
    if (result.deny !== undefined || !(await canAsk($))) {
      void refresh($)
      return result
    }
    const named = new Set([...e.command.matchAll(CHANGE_ARG)].map(([, change]) => change))
    const recorded = await askGates($, await refresh($), named)
    if (recorded.length === 0) return result
    void refresh($)
    return { ...result, context: [...(result.context ?? []), ...recorded] }
  })

  // The engine's AskUserQuestion call under each $.ui.ask of the dialog. It
  // gives each option of a question the dialog asks its why as its
  // description, which $.ui.ask does not take (E1.158), and hears whether the
  // user answered: the call resolves to an answer even when the user gave
  // none, a result with afkTimeoutMs resolved by itself after the user was
  // idle, and one with followUp asked for another round. Any other question
  // goes on as it came, and every result as it came back.
  on('tool.call', { tool: 'AskUserQuestion' }, async ($, e, next) => {
    const { questions } = e as { questions?: unknown }
    const listed: unknown[] = Array.isArray(questions) ? questions : []
    const askedOf = (entry: unknown) => (isRecord(entry) && typeof entry.question === 'string' ? memory.asked.get(entry.question) : undefined)
    const described = listed.map(entry => {
      const asked = askedOf(entry)
      if (!asked || !isRecord(entry) || !Array.isArray(entry.options)) return entry
      const options = entry.options.map((option: unknown) =>
        isRecord(option) && typeof option.label === 'string' && asked.whys.has(option.label) ? { ...option, description: asked.whys.get(option.label) } : option,
      )
      return { ...entry, options }
    })
    const ours = listed.some(entry => askedOf(entry) !== undefined)
    const result = await next(ours ? ({ ...e, questions: described } as typeof e) : e)
    const output: unknown = result.result
    const byUser = isRecord(output) && output.afkTimeoutMs === undefined && output.followUp !== true
    for (const entry of listed) {
      const asked = askedOf(entry)
      if (asked) asked.byUser = byUser
    }
    return result
  })

  // At the end of every turn, for the commands the mod does not see.
  on('turn.complete', async ($, e, next) => {
    void refresh($)
    if (e.agentId) {
      const id = e.agentId
      finished.add(id)
      if (workers.has(id) || (await $.state.get({ ...WORKER, id })).value) {
        await $.state.set({ ...WORKER, id }, null).catch(() => {})
      }
    }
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
