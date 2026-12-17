# Execution profile shared cases (E1.94)

`cases.json` fixes the execution profile of each agent ospec hands work to
(REQ-idd-036): `executionProfile` of `scripts/lib/idd-contract.js`, tested in
`scripts/lib/idd-contract.test.js`, reads its table from
`internal/iddsession/catalog.json` (`execution_profile`). The cases live here
so that a Go implementation reads the same ones.

Each case gives the `agent` it hands work to, when it names one, its `floor`
(the agent's tier in `models.yaml`, which the test checks), the risk `level`
of the change, its size as `files` and `lines`, and the `profile` it MUST
compute: its `tier` and, only when the table raises it, its `effort`.
