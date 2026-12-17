# risk-level

## Intent and acceptance

Nivel de riesgo passive, standard o high que calcula el CLI en cada cambio IDD, visible en next y status, que check solo sube y el modelo puede subir con una razón pero nunca bajar

Acceptance: Un corpus compartido fija el nivel de cada tipo de cambio en JS y en Go; el nivel no baja entre dos check; un intento de bajarlo se rechaza con su causa; la delegación y la pregunta obligatoria dan hoy el mismo resultado leyendo el nivel

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-17T01:30:58.105Z):

> cambiamos prioridad de momento, y pasamos a hacer primero el bloque C, ya te dire cuando retomamos lo de opencode, en la siguiente sesion continuamos con 1.79 / continua

Answer 1 — open-facts, user, 2026-12-17T01:51:38.990Z:

> lo recomendado
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/README.md`, `docs/roadmaps/harness-evolution.md`, `handbook/empezar/primer-cambio.md`, `internal/iddsession/catalog.json`, `internal/iddsession/iddsession.go`, `internal/iddsession/iddsession_test.go`, `internal/testdata/risk-level/README.md`, `internal/testdata/risk-level/cases.json`, `openspec/specs/idd/spec.md`, `scripts/hooks/lib/idd-session.js`, `scripts/lib/idd-catalog.js`, `scripts/lib/idd-close.js`, `scripts/lib/idd-contract.js`, `scripts/lib/idd-contract.test.js`, `scripts/lib/idd-next.js`, `scripts/lib/idd-next.test.js`, `scripts/lib/idd-record.js`, `scripts/lib/idd-record.test.js`, `scripts/lib/idd-refusals.js`, `scripts/lib/idd-signals.js`, `scripts/lib/idd-signals.test.js`, `scripts/ospec.js`, `scripts/ospec.output.test.js`, `scripts/ospec.test.js`, `skills/idd/references/open-facts.md`
- Work units: 3
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- El corpus que fija el nivel en JS y en Go vive en internal/testdata/, junto a los casos dorados que ya comparten los dos lenguajes
- Entrada (respuesta 1): orden nueva ospec record risk --change <id> --level <standard|high> --reason <texto>; la razón es obligatoria y passive no se puede nombrar, porque es el mínimo
- Tabla (respuesta 2): passive para kind docs sin señal de impacto; high con public-contract, persistent-data o security-boundary (los suelos planned y critical de K1); standard para el resto. Ni el tamaño del diff ni los sinks cuentan aparte. NO_RED_TEST_KINDS y PRODUCT_FREE_SKIP siguen mirando el kind y el diff
- Lectores (respuesta 2): la pregunta obligatoria de E1.75 (owedQuestion en JS, owesQuestion en Go y su espejo de scripts/hooks/lib/idd-session.js) se debe en un feature de nivel high, también cuando lo sube el modelo; la delegación sigue apagada en kind docs y en passive, con el mismo resultado de hoy
- Persistencia (respuesta 3): idd-state/v1 guarda solo las subidas del modelo, en un campo opcional con nivel y razón; el nivel se calcula al leer como el máximo entre la tabla (kind y señales) y las subidas, en JS y en Go desde la tabla de catalog.json. Solo una retracción baja la parte que sale de las señales; una subida del modelo no baja nunca. Los estados sin el campo siguen siendo válidos
- Salida (respuesta 4): campo risk con el nivel y su causa en el JSON de next, status, signals y record; en el texto, '; risk <nivel>' junto a '; floor <x>', que no cambia. El fichero de sesión de Stop y PreCompact no cambia (queda para E1.81)
- Errores (respuesta 5): bajar el nivel se rechaza con el código risk-lowered, el nivel vigente, lo que lo sostiene y un how; repetir el nivel vigente es un no-op con changed false; check no avisa, porque sus señales solo suben
- Roadmap: la ficha de E1.79 pasa a hecha y el orden recoge que el usuario aparcó el 2026-12-17 la paridad de OpenCode (E1.144 a E1.153) y los ítems de Cursor, Codex y Copilot (E1.123, E1.111 tramos 6 y 7, E1.122) hasta que diga, con E1.79 como siguiente del bloque C
- La causa de un nivel que da el tipo es solo 'kind <tipo>': con la frase entera, la salida JSON de record assumption pasaba del techo de bytes de E4.16
- catalog.json cambia impact_signals por risk_levels y risk_table (el nivel de cada tipo y de cada señal); Go calcula el nivel con ellos y owesQuestion lee high
- record y signals devuelven risk junto a su next, que lo deja fuera como deja intent; check, run y review no lo devuelven
- El paso ask-open-facts nombra signal cuando la pregunta la debe una señal y risk: high cuando la debe la subida del modelo
- skills/idd/references/open-facts.md nombra ospec record risk para un riesgo que ninguna señal muestra, porque sin eso el modelo no sabe que puede subirlo
- risk_raise es un campo nuevo de state.yaml: un CLI anterior rechaza un estado que lo tiene, así que la vuelta atrás espera a que ningún cambio abierto tenga una subida
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-17T02:10:22.855Z)
- ev-2: contract-spec-and-test for contract-spec-and-test (2026-12-17T02:10:22.855Z)
- ev-3: adr-impact-declaration for adr-impact-declaration (2026-12-17T02:10:22.855Z)
- ev-4: migration-test for migration-compat-and-test (2026-12-17T02:10:41.124Z)
- ev-5: check-run for checks-pass (2026-12-17T02:13:10.189Z)
- ev-6: contract-spec-and-test for contract-spec-and-test (2026-12-17T02:13:10.189Z)
- ev-7: adr-impact-declaration for adr-impact-declaration (2026-12-17T02:13:10.189Z)
- ev-8: migration-test for migration-compat-and-test (2026-12-17T02:13:15.553Z)
- ev-9: frozen-review for trust-review (2026-12-17T02:19:33.102Z, subagent-stop)
- ev-10: living-doc-current for living-doc (2026-12-17T02:19:37.660Z)
<!-- ospec:evidence:end -->
