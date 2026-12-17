import type { Register } from 'claude-code'

// OSPEC_CLAUDE_MOD marks every process the session starts after it, so
// `ospec doctor` run from the session sees the mod active. Its value is the
// version of this plugin, read from its manifest. ospec works the same without
// the mark, and the engine keeps a failing hook from stopping the session.
export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    let version = 'unknown'
    try {
      const manifest = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`)) as { version?: unknown }
      if (typeof manifest.version === 'string' && manifest.version) version = manifest.version
    } catch {
      // Without a readable version the mark still says the mod is active.
    }
    await $.env.set('OSPEC_CLAUDE_MOD', version)
    return next(e)
  })
}
