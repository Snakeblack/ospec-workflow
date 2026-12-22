// The state this mod keeps for the session: the rows of the band above the
// prompt, one per open IDD change, read from `ospec status --json`, and the
// folder of the ospec-workflow plugin the session loaded.
export type OspecWorkflowModBand = string[]
export type Taken = { change: string; gate: string; shown: string }

declare module 'claude-code' {
  interface PluginState {
    'ospec-workflow-mod': { band: OspecWorkflowModBand; root: string; taken: Taken[] }
  }
}
