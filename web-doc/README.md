# Dependencias de la documentación web

## Excepción temporal para domutils

En la cadena `astro → svgo → css-select → domutils`, pnpm fija `domutils` en 4.1.0 solo cuando lo solicita `css-select`. Esto corrige dos avisos altos y cuatro moderados. La versión 6.0.0 de `css-select` declara `^3.2.2`, que excluye la versión corregida.

Retira la excepción de `pnpm-workspace.yaml` cuando la cadena de dependencias admita una versión corregida por sí sola. Desde `web-doc/`, regenera el lockfile con `pnpm install --lockfile-only`. Comprueba con `pnpm why domutils` y `pnpm audit` que no reaparecen los avisos. Ejecuta `pnpm install --frozen-lockfile` y `pnpm build`, y revisa la navegación, los SVG y los diagramas Mermaid.

## Cuatro avisos activos al 2 de enero de 2027

`svgo` y `css-select` incorporan `css-what` 7.0.0. Actualiza ambas rutas cuando admitan 8.1.0 o una versión posterior corregida. Los tres avisos son moderados.

- [GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4) por inyección CSS.
- [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942) por agotamiento de pila al analizar selectores anidados.
- [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff) por agotamiento de pila al serializar selectores anidados.

Mermaid incorpora KaTeX 0.16.47. El aviso de gravedad baja [GHSA-238p-pmpm-9mq7](https://github.com/advisories/GHSA-238p-pmpm-9mq7) describe cómo eludir restricciones de confianza si ya hay contaminación de prototipos. Actualiza Mermaid cuando admita KaTeX 0.18.2 o una versión posterior corregida.
