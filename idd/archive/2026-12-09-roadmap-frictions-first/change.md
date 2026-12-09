# roadmap-frictions-first

## Intent and acceptance

Las fricciones del harness (E1.115, E1.117 a E1.120) pasan por delante de la instalación en los hosts y el cierre del modo automático (E1.123, tramo 6 de E1.111, E1.122 y tramo 7)

Acceptance: El roadmap pone E1.115, E1.117, E1.118, E1.119 y E1.120 justo detrás de E1.127, y E1.123, el tramo 6 de E1.111, E1.122 y el tramo 7 detrás de E1.120, con el motivo y la fecha; las filas, el bloque C, el grafo del modo automático y las fichas afectadas dicen el mismo orden

## Request and answers

<!-- ospec:log:start -->
Request (2026-12-09T01:49:31.649Z):

> ok, pasamos todo lo que hay en fricciones del harness como prioritario antes que instlacion en los hosts y cierre del modo automatico, ya que actualmente no tengo suscripciones en cursor, codex, copilot, lo haremos una vez terminado el apartado de fricciones del harness
<!-- ospec:log:end -->

## Plan

<!-- ospec:plan:start -->
- Files: `docs/roadmaps/harness-evolution.md`
<!-- ospec:plan:end -->

## Decisions

<!-- ospec:decisions:start -->
- E1.123 cuenta como instalación en los hosts, como en la lista que el usuario nombró, aunque se compruebe sin Cursor: va detrás de las fricciones
- A petición del usuario en el mismo cambio («dale un hueco fijo de acuerdo a la casuística»), los ítems fuera del orden ▶ reciben hueco por el código que tocan: E1.103 tras E1.115, E1.104 tras E1.117, E1.91 tras E1.118, E1.97 tras E1.91 y antes de E1.119, E1.90 cierra las fricciones
- E1.96 va tras los avisos del guard; E1.62 justo tras E1.60; E1.54 y E1.88 cierran el bloque C
- Bloque E nuevo tras el D: E1.99, E5.15 y E5.9; un ítem de E5.x que llegue por demanda entra al final de E; E1.89 sigue sin hueco, detrás de E1.30 y E1.28
<!-- ospec:decisions:end -->

## Evidence

<!-- ospec:evidence:start -->
- ev-1: check-run for checks-pass (2026-12-09T01:55:17.977Z)
- ev-2: living-doc-current for living-doc (2026-12-09T01:55:18.051Z)
<!-- ospec:evidence:end -->
