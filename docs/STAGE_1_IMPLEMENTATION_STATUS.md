# Stage 1 implementation evidence

[Stage 1 plan](STAGE_1_WORLD_GENERATOR_PLAN.md) · [Issue register](PROJECT_ISSUES.md) · [Root](../README.md)

## Current checkpoint

T01 has started. The initial workspace pins direct dependencies and includes strict TypeScript, ESLint, Prettier, Vite, Vitest, fast-check and Playwright; a real Babylon/Havok smoke path, one worker echo with explicit W3C context, a test clock, an independent negative-control oracle and README presence/local link checks. These are code changes, not verified outcomes.

The authoring environment could not resolve github.com or registry.npmjs.org. Local execution remains unavailable. [First CI run](https://github.com/Fleynaro/Scenurgy/actions/runs/48597391586) installed npm dependencies and Chromium successfully, then failed TypeScript checking on Playwright's reducedMotion option (TS2769). The follow-up moves it to contextOptions. A generated lockfile is in the first run artifact, not yet committed. Lint, Vitest, browser screenshot and mobile measurement remain unverified. The selected provisional mobile reference profile is a physical Android phone with a midrange GPU, 4 GB RAM, Chromium, 60 Hz and native resolution; the exact available model/OS/browser build must be recorded before measurement. Do not claim G24 from desktop emulation.

T01 remains open: dependency lock and CI results, actual capture and inspection, physics and rendering validation, worker/transfer/frame/long-task/resource counters, structured fixture reports/repro CLI, full documentation checks and telemetry collector/metrics/export failure evidence are required. T01u through T11 are not implemented. No issue or release gate is marked VERIFIED. No owner-approved architecture invariant or acceptance threshold has been changed.

## Second CI run

[Run 2](https://github.com/Fleynaro/Scenurgy/actions/runs/48597757415) passed strict TypeScript checking but failed lint with 11 diagnostics. The next commit replaces the callback-mutated boolean with an AbortController, types OpenTelemetry carrier callbacks, and corrects void-returning test callbacks without suppressing any lint rule. All downstream checks await rerun.

## Extended T01 probe

Implemented bounded frame timing, long-task availability and counts, live scene resource counts, a real 4 KiB round-trip transfer, abort fencing, an analytic sphere/floor contact check and versioned positive/negative fixture reports with an oracle replay CLI. The metrics are diagnostic and not a G24 pass. Full report environment pins, device run, telemetry export stack and provider fixtures remain pending. CI evidence will be recorded after execution.

[Run 3](https://github.com/Fleynaro/Scenurgy/actions/runs/48598305591) reduced lint failures from 11 to 2, both caused by static narrowing across asynchronous lifecycle checks. The following change reads the live signal through a predicate instead of removing cancellation checks. A temporary branch-scoped bootstrap workflow is added to commit npm's generated lockfile; ordinary validation remains read-only.

## Locked dependencies and first executed test suite

The [one-time lock run](https://github.com/Fleynaro/Scenurgy/actions/runs/48598920999) successfully committed package-lock.json ([e89eb38](https://github.com/Fleynaro/Scenurgy/commit/e89eb38fe042f25cf9563e7c364ac39534ec13b7)). Removed its write-enabled workflow; normal CI now uses npm ci. [Run 5](https://github.com/Fleynaro/Scenurgy/actions/runs/48598920114) passed typecheck, strict lint, current documentation checks, 15 Vitest cases and the production build. Coverage was 100% for the two included test-harness modules only. Browser failed due to ambiguous status role and a double-escaped seed regex, confirmed from the downloaded Playwright trace. The follow-up fixes both and adds a negative seed case. Build warned of a 5.19 MB minified entry bundle; direct Babylon imports and dynamic renderer loading are introduced and must be measured again. Browser and mobile evidence remain pending.

[Run 6](https://github.com/Fleynaro/Scenurgy/actions/runs/48599551469) used npm ci successfully and passed typecheck, lint, docs, 15 Vitest tests and production build. The initial JS chunk fell from 5190.93 kB minified / 1152.91 kB gzip to 42.07 kB / 13.42 kB; the lazy renderer is 1201.52 kB / 299.94 kB, with separate shader and WASM assets. This is bundle-size evidence, not an FPS improvement claim. Invalid seed test passed; real worker trace correlation succeeded in the downloaded Playwright trace. The actual browser then failed Havok initialization because Vite dev dependency prebundling served HTML in place of the adjacent WASM file. The next commit excludes Havok from dev prebundling and adds separate dev/production browser cases, right-handed scene mode and FPS/P99 counters. The documented Babylon/Vite workaround is referenced in vite.config.ts and verified only by the next run.
