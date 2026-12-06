# Changelog

## Unreleased

- Add optional per-layer `symbolModule` generators for MapLibre missing style images.

## 0.2.0 (2026-12-05)

- Support reusable function-based MapLibre styles with per-layer options and correct resolution of relative style resources.
- Add configurable, persisted style settings and a consistent Map Settings interface for module-based and JSON styles.
- Add a safe data-update workflow with one check for local and online file state, size, and date; preserve local status when the update server is unavailable; and request confirmation before atomically installing newer data.
- Stop polling the chart sequence after downloads; the success dialog now asks the user to reload the chart.
- Improve the online/offline vector chart configuration and provide checks for the plugin's JavaScript and Python code.

## 0.1.0 (2026-11-09)

- Establish browser-based MapLibre rendering for vector charts, with clear symbols and labels across zoom levels and configurable display options.
