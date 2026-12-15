# Stock Chromium: short camera-gap attribution

**Apply-only diagnostics. No live trace bundled, no runtime opt-in or default change.**
This procedure never loads the writer candidate. It runs stock A from the same exact world tree with the existing test-only flight observer, through only (−2,0) → (−1,0) → (0,0), and finishes the measurement on the second GPU-ready fence. This is not a four-boundary trial and is not pooled with earlier A/B or A/A.

## Local checks without starting Chromium

```sh
d=tools/stream-install/byte-bound/chromium
node "$d/short/self-test.mjs"
python3 "$d/short/analyse.py" --self-test
bash -n "$d/short/run.sh"
```

The tests exercise observer installation and the delivery/cap accounting shape, matching anchors, clock skew, PID/thread selection, filtering, missing CPU counters, a reported trace-buffer loss, overlap unions and avoidance of nested/partial-task CPU sums. An additional offline integration check was run on the first two legs sliced from already-recorded A1: signed identity and the 13 steady ordinals matched, the approach maximum was 1705.4 ms with 1674.0 ms outside observed callbacks, and the P95 inside dispatch → commit on (0,0) was 30.8 ms. This is a self-check of the analyser, not another timing sample or a test of Chromium CDP behaviour.

## One future run, a separately reserved quiet Linux slot

From the pinned archive checkout with local source objects and the [same toolchain](../README.md), prepare or reuse a stock-only bundle. Builds must happen **outside** the measured slot.

```sh
d=tools/stream-install/byte-bound/chromium
work=$(mktemp -d)
bash "$d/replay.sh" "$work/stock" build-stock
# Only after confirming a separate quiet slot:
bash "$d/short/run.sh" --slot-confirmed "$work/stock" "$work/measure-one" trace
```

The runner requires exact stock app/worker/observer SHA-256, the pinned tree and the existing [preflight and postflight limits](../noise/NEXT.md). It does not retry. A preflight refusal starts no Chromium. If two naturally separated reserved slots refuse, defer; do not relax limits or loop. Startup tests, a different GPU and the shortened route are not performance baselines for earlier flights.

Only one mode is selected per invocation:

* `off`: the two-boundary probe and existing passive clocks only, no extra marker, no LongTask observer, no CDP trace.
* `longtask`: passive LongTask clock, without CDP tracing, for a separate overhead/control run if justified.
* `trace`: same LongTask plus four User Timing markers and limited CDP trace categories. The cap and stop are not a promise of low observer overhead. Do not launch all modes without a separate reason and quiet slots. A paired comparison of modes requires measuring both freshly and separately; no overhead number is inferred here.

`run.sh` uses the existing loopback server and external memory sampler; no external browser session. It validates scenario, browser and renderer, role counts, package inventory hashes, page positions and actual endpoint poses, and the exact first 20 worker replies (ID, owner, crop, counts). No new page dispatch may begin before the final fence. The final PNG is verified against its own capture; (0,0) is not the earlier (1,−1) fixed view, so do not compare those PNGs. Match the 13 request-free approach gaps only if ordinals 2–14 from precisely 15 actual updates are really clear of dispatch and the prior fence. Otherwise label unmatched and report the complete approach.

## Evidence and limits

* `timing.json` contains sanitized observer data. LongTask timestamps come from entry start/duration rather than callback delivery. Unsupported, application overflow and any reported browser drops are explicit. Unknown dropped-entry reporting is not proof of complete coverage. A callback emitted after the terminating fence is not part of this window.
* `trace` requests `toplevel`, `blink.user_timing`, `devtools.timeline`, `cc`, `viz` and `gpu` only where supported. It enables argument filtering, disables stacks/system trace, limits the buffer to 8 MiB and aborts a returned stream over 12 MiB. The raw trace is not retained. The reduced output keeps only anonymous slots, allowlisted role/categories, clocks and optional task CPU durations. Unsupported span encodings and cap overflow are reported; alignment/capture loss is an unavailable trace, not zero work.
* Align Generate click, first ready marker, flight start and endpoint fence on the same confirmed renderer-main thread. Verify clock alignment residual ≤0.5 ms. Record adjacent frame/draw timestamps and saved end-of-span queue state near each witness; queue state at one observed callback is not continuous GPU state. The two axes are concurrent: phase (free, centre, owners, delivery, stage, drain, warm, publish, project, fence) and client work (poll, pump, spare, draw, frame). Do not add them together.
* CPU time is provided only for complete non-overlapping outer tasks with `tdur`, not inferred from `dur` or apportioned for partial overlaps. Wall duration by trace category is a union per thread but may overlap other categories and threads. Optional process CPU snapshots aggregate **all** threads from before Generate to after the endpoint fence, plus measured CDP request brackets. These cannot attribute one specific gap to a CPU, worker or GPU.
* Stock boot has no per-shader or main-loop span hooks until flight starts; startup reports the passive LongTask/trace windows, actual initial scene observation and gateway service separately, not detailed shader causality. A gap outside observed callbacks can include unsampled JS, browser scheduling or compositor pressure. GPU-ready is not display scanout. No diagnosis of a GPU block follows solely from elapsed time or absence of a LongTask.

If the live evidence is still ambiguous, stop. This diagnostic does not authorize a scheduler change, a production rollout or use of a user's device.
