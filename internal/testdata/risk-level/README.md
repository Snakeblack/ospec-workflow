# Risk level shared cases (E1.79)

`cases.json` fixes the risk level of each kind of change (REQ-idd-035) for
both implementations: `riskOf` of `scripts/lib/idd-contract.js`, tested in
`scripts/lib/idd-contract.test.js`, and `RiskLevel` of
`internal/iddsession`, tested in `internal/iddsession/iddsession_test.go`.
Both read the table from `internal/iddsession/catalog.json`.

Each case gives the intent `kind` (null while the intent is ambiguous), the
ids of the recorded `signals`, the level the model raised the change to as
`raise`, when it did, and the `level` both MUST compute (null for none).
