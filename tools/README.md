# Engineering tools

[Root](../README.md) · [Documentation policy](../AGENTS.md)

[Documentation check](check-docs.mjs) verifies all Git-maintained and new nonignored directory READMEs, local file links and ordinary Markdown heading/explicit anchors. Run npm run test:docs. [Link parsing](markdown-links.mjs) is independently checked by [parser tests](markdown-links.test.mjs); complex Markdown extensions, schema examples and substance review are still pending GP05 requirements; this check does not certify them.

[Replay CLI](reproduce.mjs): npm run test:reproduce -- --report PATH recomputes the echo oracle for exact recorded input/observation using the same TypeScript test. A captured failing observation produces a nonzero exit code. Full browser and generation schedule reproduction remains pending.

[Evidence replay checker](check-replay-evidence.mjs) requires both dev and production positive and negative oracle JSON files and rejects infrastructure failures instead of treating every nonzero exit as a valid negative control. Browser evidence can also be replayed via reproduce.mjs: it checks exact Git revision, lock SHA-256, clean checkout, Node/platform and named browser profile/version before running the real fixture with its recorded seed. It is an initial fixture-specific reproduction protocol; GPU/driver and later generation schedules still require richer evidence.

[Kestrel authoring](write-courier-glb.ts) writes the fixed reference and coarse GLB files for the [Atlas courier](../asset-packs/atlas/courier/README.md). The checked-in artifacts are part of the pack. Under Node 22.16 run `node --experimental-strip-types tools/write-courier-glb.ts --check` to compare both against their source without rewriting them. Run the command without `--check` only when updating the original model and reviewing new artifact pins.

[Stage 1 release preflight](stage1/README.md) inspects a candidate assertion manifest and returns the exact blockers, keeping local foundation results separate from authorized release evidence. Run `npm run verify:stage1`.

[Provider fixture commands](provider-fixtures/README.md) select a real builder/case, check independent headless geometry and run isolated production Chromium capture for human review without accepting baselines.
