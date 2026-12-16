# Engineering tools

[Root](../README.md) · [Documentation policy](../AGENTS.md)

[Documentation check](check-docs.mjs) verifies all Git-maintained and new nonignored directory READMEs, local file links and ordinary Markdown heading/explicit anchors. Run npm run test:docs. [Link parsing](markdown-links.mjs) is independently checked by [parser tests](markdown-links.test.mjs); complex Markdown extensions, schema examples and substance review are still pending GP05 requirements; this check does not certify them.

[Replay CLI](reproduce.mjs): npm run test:reproduce -- --report PATH recomputes the echo oracle for exact recorded input/observation using the same TypeScript test. A captured failing observation produces a nonzero exit code. Full browser and generation schedule reproduction remains pending.

[Evidence replay checker](check-replay-evidence.mjs) requires both dev and production positive and negative oracle JSON files and rejects infrastructure failures instead of treating every nonzero exit as a valid negative control. Browser evidence can also be replayed via reproduce.mjs: it checks exact Git revision, lock SHA-256, clean checkout, Node/platform and named browser profile/version before running the real fixture with its recorded seed. It is an initial fixture-specific reproduction protocol; GPU/driver and later generation schedules still require richer evidence.

[Provider fixture commands](provider-fixtures/README.md) select a real builder/case, check independent headless geometry and run isolated production Chromium capture for human review without accepting baselines.
[A-wing panel intake](a-wing/README.md) compiles an attributed set of geometric panels and surface cuts, with no third-party textures.

[Private Lambda mesh intake](lambda-remake/README.md) verifies one owner-supplied GLB offline.
[MTT source compiler](mtt-remake/README.md) recovers the articulated deck transport from two private OBJ members.

[Human-base extraction](human-bases/README.md) reproduces the attributed CC0 Studio source cages and optional anatomical data offline.

[Gait calibration](../asset-packs/animations/kinematics/README.md#calibrating-level-walking-and-running) compares [live procedural markers](gait-probe.ts) to [offline CMU ASF/AMC measurements](gait-reference.py). Neither tool ships with the game.

[World prompt authoring](world-prompt/README.md): server-only composition of the optional relay and the installed VectorMap catalog.

[Models geometry audit](gallery-geometry-audit.ts) lists which installed cards expose geometry quality. Run `node node_modules/vite-node/vite-node.mjs tools/gallery-geometry-audit.ts`. This is an inventory, not visual acceptance.

The [AAT survey](aat-survey/README.md) extracts the user-supplied bind surface and cuts its roof aperture offline.

The [AT-AT survey](at-at-remake/README.md) reconstructs a neutral bind pose from one posed polygon reference and verifies each original edge.

[OG-9 source survey](og-9-remake/README.md) extracts the 55-joint skin and geometry without texture or motion data.

[AT-TE rig survey](at-te-remake/README.md) isolates the six-leg model, skin and source animation for native Models playback.

The [HAVw A6 converter](juggernaut/README.md) prepares the user-supplied noncommercial transport shell for the Star Wars pack without importing maps.

[Standalone Ara 3D Gen](ara/README.md) is an optional externally cached reference viewer. Neither its checkout nor its dependencies are Scenurgy workspaces.

## Ara geometry authorship

[The offline Ara body converter](ara-geometry/README.md) reproduces the pinned
CC0 source geometry and rig bindings. It does not install a runtime provider.
