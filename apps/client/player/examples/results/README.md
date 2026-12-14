# Prerendered World results

These images accompany exact editable [World examples](../README.md).
They use verified cold geometry from the real native producers. CPU views
and floor plans are not viewport screenshots or measurements of mobile
performance. They omit scene elements outside the recorded projection.

From the repository root with the installed Node 22 toolchain and dependencies:

```sh
npm run previews:world -- --list
npm run previews:world -- --write --case west-gallery
npm run previews:world -- --check --case west-gallery
```

Omit `--case` for all supported results; repeat it for a subset. The command does
not open the app or a browser, or start a listening development server. It runs only selected
headless producer tests, stages all outputs in a temporary directory, and
validates their provenance before writing known output paths. `--check`
regenerates and compares both the picture and its receipt without rewriting
either. Missing/stale files exit nonzero; run `--write` and review the diff.

Each `*.provenance.json` records the exact source and output paths, source SHA-256,
installed catalog lock, effective seed, output SHA-256, dimensions, and CPU
view or plan type. The [launcher](../../../../../tools/world-previews.mjs)
defines the supported input-to-producer/output mapping; other presets are not
inferred by filename or claimed to have verified previews.
