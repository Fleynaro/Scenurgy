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

## First passing end-to-end foundation candidate

[Run 7](https://github.com/Fleynaro/Scenurgy/actions/runs/48600166554) on [9a11456](https://github.com/Fleynaro/Scenurgy/commit/9a114566dd36cab5e51f324cfd271b625f73665a) completed npm ci, strict typecheck/lint, documentation check, 16 Vitest tests, production build and four Playwright tests across dev and production. Real worker trace correlation and 8192 transferred bytes, actual Havok sphere/floor contact, PBR rendering and cleanup command succeeded. Coverage 100% applies to the two harness modules only, not the whole engine. [Artifact](https://github.com/Fleynaro/Scenurgy/actions/runs/48600166554/artifacts/16430652038) contains the captured PNGs and reports. Both original 1068x520 screenshots were opened and inspected: sphere and floor rendered with expected material distinction, but contact looked visually ambiguous without a shadow. A reference-lighting shadow improvement remains pending. Original SHA-256: dev `9f7b5adbbc42acc463bd7c7dcb33d79147fed73258337c1ade4b56854ac39fbe`; production `13301c1b0026a4b06bc6b2c78674a4a8fe4b5f5c473d061e32d94cff50570867`. Actual contact heights were approximately 0.70001 m and 0.70000 m against the independent 0.7 m expectation. Short software-renderer samples (38/44 intervals) are not physical performance evidence; P99 was about 83/82 ms and long-task counts 2/1. Do not certify G24.

[Run 8](https://github.com/Fleynaro/Scenurgy/actions/runs/48600505124) introduced repository-wide README/local link/anchor checks with two parser tests; both passed, but four valid directory links ending in `/` were incorrectly rejected. [899a002](https://github.com/Fleynaro/Scenurgy/commit/899a00245886603d1d48223f3e31729af23de3cf) normalizes trailing separators. Recheck the new candidate. Automatic CLI replay in CI and explicit report-file export remain pending. A multi-file branch ref update failed; unpushed candidate commits do not count as implemented changes.

T01 remains in progress: no full release gate, actual physical mobile profile, complete report pins/reproduction, whole-production coverage, or OTLP collector/metrics backend is verified. No T02–T11 features are claimed.

## T01u initial shell and reference visual improvements

[Run 11](https://github.com/Fleynaro/Scenurgy/actions/runs/48600969364) passed the updated documentation check and all preceding foundation checks. Implemented the neutral DOM/vector cold menu, cosmetic preferences, keyboard-accessible native settings dialog, separate Studio HTML entry with a lazy one-engine fixture, and actual directional shadow mapping for the contact reference. Player generation/save controls remain disabled with an explicit reason. Added browser tests and explicit fixture JSON files. These changes require fresh CI and visual review; U1/UI01 is not yet verified. T01's mobile and telemetry gaps remain open; the shell work builds only on the already passing browser prerequisite, without asserting T01 release completion.

[Run 12](https://github.com/Fleynaro/Scenurgy/actions/runs/48602176617) passed typecheck, lint, 19-directory/41-file documentation checks, 16 Vitest tests, build, both reference physics cases, both menu cases and the production Studio preview. Three browser cases failed: invalid-seed tests still targeted the old menu URL, and the dev Studio HTML referenced a source file outside the Vite root as a browser URL. Correct the test route and add a root module bridge without merging Studio into the player bundle. Rerun all eight cases.

## OTLP and visual review follow-up

Run 12's actual desktop/mobile player, production Studio, and both reference-scene PNGs were opened. The neutral menu is readable but the desktop title wrapped excessively and the primary action was below the 800px viewport; tighten layout and add an independent bounding-box check. The first directional shadow was still not visibly distinguishable, so use a fixed finite shadow projection and Poisson sampling, then recapture. Do not approve the visual gate until new screenshots are reviewed.

Added the official opt-in OTLP/HTTP trace, log and metric exporters and a pinned local-only Grafana LGTM Compose stack. The receiver tests check actual wire requests and error isolation. Dependency lock refresh is required, then CI and actual collector validation. Network export remains disabled by default. No mobile evidence or release gate is claimed.
