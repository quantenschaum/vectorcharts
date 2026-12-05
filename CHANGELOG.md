# Changelog

## 0.2.0 (2026-12-05)

- Add a reusable FNC style module for the offline DE, NL, and US charts, with each layer selecting its PMTiles archive through `styleModuleOptions.tileurl`.
- Add style-module parameter controls and per-layer fixed options. Resolve relative style resources on initial load and whenever the style is regenerated.
- Add Map Settings persistence keyed by chart and layer, support settings from JSON style `state`, and make Reset apply defaults and close the dialog.
- Expand the catalog with online OFM and OpenWaters charts and local Seekarte.org, NV, Skippo, and GlobalTerra chart definitions and assets.
- Add a Make target to generate the Seekarte style and a `make check` target for JavaScript linting and syntax checks; update the README with current configuration details.

## 0.1.0 (2026-11-09)

- Add chart rendering and quality screenshots to the README, with notes on crisp zoom-independent rendering, upright labels in head-up mode, configurable lights, and available quality information.
