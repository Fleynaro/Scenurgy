# Clone Trooper · Phase I · Draa

[Star Wars characters](../README.md) · [Native implementation](native/README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md)

In **Models → Star Wars → Characters**, select **Clone Trooper · Phase I · Draa**. The first preset uses the exact intact reference geometry. The clean preset changes paint, crest and wear independently. The [builder](builder.ts) and Models share one assembly; all necessary mesh data is already in the checkout. No GLB, external loader, original textures, original UVs or opt-in flag is involved.

## Provenance

The tracked native geometry was converted offline from the project owner's supplied export of the Phase I Draa variant, identified as `clonetrooper_p1_41_draa`. The [artist's Movie Battles II portfolio](https://macemadunusus.artstation.com/projects/3oAbDY) lists **Phase 1 Draa** by **Mace Madunusus**, credits the base **Phase 2 Clone Trooper Model** to **AshuraDX**, and credits additional model parts to **Scerendo**. The mesh remains attributable to those creators. Scenurgy supplies the native assembly, surface ownership, generated finishes and shared animation retarget. This note does not assign a license to the original model.

## Controls

| Control | Domain / nominal value | Effect |
| --- | --- | --- |
| Standing height | 1.55–2.14 m / 1.82 m | Uniform change to mesh and skeletal pivots. |
| Helmet crest profile | 0.84–1.17 / 1 | Vertical fin scale about its helmet join. |
| Shell / unit paint | packed sRGB8 / `#e7e7e4`, `#536d59` | Independent enamel and marking pigments. |
| Field abrasion | 0–1 / 0.82 | Local wear, with no baked lighting. |
| Abrasion seed | integers 0–65,535 / 41 | Reproducible marks. Does not change geometry. |
| Distance detail | Near / Mid / Far | Indexed simplification, independent of material quality. |

Near at Standard geometry retains all **9,034 exterior triangles**, 68 subassemblies and 99 triangle owners. The source's interior damage caps are not part of this intact presentation. Mid and Far simplify within ranges; geometry Eco can select the middle surface at close range. Separate Eco, Standard, HD and Ultra material tiers generate colour, micro-normal and roughness/metallic channels. The shared 61-joint hierarchy plays neutral, walk, run, squat and a planted-foot turn. This card does not provide a playable World character, weapon, independently fitted equipment, collision recipe or damage simulation.

## Reproduce

1. Run `npm ci` and `npm run dev -- --port 4356`.
2. Open `/models.html?model=star-wars%2Fclone-trooper-phase-i-draa`. Camera locations include all four sides, helmet detail and three-quarter. **Animate** shows the shared clips and the step turn.
3. Run `node tools/provider-fixtures/clone-phase-one-capture.mjs http://127.0.0.1:4356` for actual Babylon PNGs in the ignored `test-results/clone-phase-one` directory. The offline source and comparative evidence are not installed with the model.
4. Run `npm exec vitest run -- tests/unit/clone-phase-one.test.ts tests/unit/clone-phase-one-pose.test.ts tests/unit/gallery-surface-map.test.ts`. The [contact test](../../../../tests/unit/clone-phase-one-pose.test.ts) checks real skin/indices, exact boot-floor envelopes and 50 nominated armor-pair intersections at 64 frames in five actions. It does not assert zero overlap in untested parts or clips.