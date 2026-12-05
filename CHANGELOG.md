# Changelog

## 0.2.0 (2026-12-05)

- Support reusable function-based MapLibre styles with per-layer options and correct resolution of relative style resources.
- Add configurable, persisted style settings and a consistent Map Settings interface for module-based and JSON styles.
- Add a safe data-update workflow that prompts for missing local data on layer activation, compares local and remote dates, shows available size/date metadata, requests confirmation, atomically installs newer data, and uses AvNav's chart sequence mechanism to reload it.
- Improve the online/offline vector chart configuration and provide checks for the plugin's JavaScript and Python code.

## 0.1.0 (2026-11-09)

- Establish browser-based MapLibre rendering for vector charts, with clear symbols and labels across zoom levels and configurable display options.
