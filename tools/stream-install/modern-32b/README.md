# Streaming proof on the newer urban tree

**Separate experiment; no runtime promotion.** The modern source is `32b801df28fbd08f29b1a19fa1215463cb140627` (tree `513a0818c110e50699aa0ea98fe71090d4029a5d`). It is not the older 52c3e2f measurement. Both variants use the ordinary two-slot gateway and the same generated map, PBR, admission and visibility barriers. The only build difference is the identical [CanonicalWriter candidate](candidate.patch) applied in temporary B; no global cache, prefetch, Rust or alternative streaming scheduler.

The candidate applied with zero fuzz and retained both expected file SHA-256s. The stock canonical source also has the same SHA-256 as the earlier experiment. Viewer and residency changed on the newer tree, so the passive observer was rebased by merging each old instrumented file onto the newer stock file. Its [resulting contextual patch](observe-modern.patch) applies with zero fuzz; it does not copy the old viewer or alter authored-fire/period material paths. The old worker observer `f31d13fc4779b282b864c80ce9c86bc0015896b5` remains a tool input only.

## Reproduce on Linux

For Node 22.16.0, local Git objects, installed workspace dependencies and Playwright Chromium 134.0.6998.35. Set `TMPDIR` with sufficient memory-backed or disk space. Prepare builds outside measured slots. Revisions passed by `SOURCE_COMMIT` / `FINGERPRINT_SOURCE` must have the same pinned trees, not just similar source paths.

```sh
d=tools/stream-install/modern-32b
out=$(mktemp -d)
bash "$d/differential.sh"
bash "$d/fingerprint.sh" "$out/exact"
bash "$d/replay.sh" "$out/browser" build
cp "$out/exact/identity.json" "$out/browser/identity.json"
# Each of these needs a separately reserved quiet slot:
bash "$d/replay.sh" "$out/browser" smoke --slot-confirmed
bash "$d/replay.sh" "$out/browser" AB --slot-confirmed
bash "$d/replay.sh" "$out/browser" BA --slot-confirmed
```

The four crossings follow Hillside homes, seed 909, Single / Mid / HD, 15:00, no horizon/apron: (−2,0) → (−1,0) → (0,0) → (0,−1) → (1,−1), camera input Shift+D. The fresh stock witness freezes this revision's inventory, same-view endpoint digest, fence positions and exact job identity. Old timing and old geometry records are not a dependency. Node provides the full per-instance SHA, including scalar fields and typed-array view bytes. Browser identity covers the compact inventory, counters, roles and screenshots; it is not a substitute for the Node geometry proof.

The recommended change for a future comparison is **a lower-contention host**, not a different route or another retry on the observed host. Keep the same released code, both bundles, renderer and four boundaries. Require the conservative Linux preflight and its independent end-of-run check in every trial. High host steal can start after a quiet preflight; do not promote a partial record simply because the whole route completed. No timing inference from the fingerprint proof.

## Results on this exact modern pin

* Node differential passed 222 documents, 14,491 byte-budget cases, 255 invalid cases, 666 hash checks and 68 fragment probes, including the Unicode threshold cases.
* Node A/B over five complete admitted windows produced [identical aggregate page and instance fingerprints](fingerprint.json): 42,949,504 packet-accounted bytes and 1,208 window instances in sum. Both used two standard workers and the same crop claims. There were no missing windows or issues that prevented admission. This is not a timing result. Near/Far, coast and medieval presets were not exercised by this check.
* Chromium [A0 route/proof record](pilot-rejected.json) completed all four crossings, 33 worker replies and all GPU-ready observations with the same digest as the older Hillside picture. This route does not establish coverage of the new medieval assets. Starting host steal samples were 2.36%, 1.32% and 1.12%, while the observed run had **22.03%** steal; the limit is 5%. The runner refused to make it a baseline and B was not flown. For diagnostics only, A0 saw 14,627.7 ms of guard hold, 7,158.6 ms worst hold, 12,939 ms to first ready, and 811.4 MiB sampled browser PSS. The evidence does not support a new speed or responsiveness claim.

Do not pool the rejected flight with an earlier experiment, treat its numbers as the performance of the user's hardware, or enable the candidate on this evidence.
