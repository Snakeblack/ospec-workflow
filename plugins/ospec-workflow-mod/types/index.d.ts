// The state this mod keeps for the session: the rows of the band above the
// prompt, one per open IDD change, read from `ospec status --json`, the
// loaded plugin folder, taken gates and each worker’s original assignment.
export type OspecWorkflowModBand = string[]
export type Assignment = { change: string; cwd: string; unit: number; paths: string[] }
export type Taken = { change: string; gate: string; shown: string }

declare module 'claude-code' {
  interface PluginState {
    'ospec-workflow-mod': { band: OspecWorkflowModBand; root: string; taken: Taken[]; worker: StateFamily<Assignment | null> }
  }
}
