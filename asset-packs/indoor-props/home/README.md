# Household object construction

The [catalogue](gallery.ts) is an ordinary pack entry point. It imports one independent geometry recipe per item. [Design](design.ts) turns each recipe's integer dimensions, per-material colours and edited example patches into complete, validated Gallery values. Preset names and tags are not inputs to generation. A caller may mix dimensions and fittings across examples within the same item.

```ts
import cards, { prepareHomeware, buildHomeware } from "@scenurgy/indoor-props-pack/home";
const kettle = cards.find((c) => c.id === "kettle");
const start = kettle?.presets[0]?.values;
if (start) {
  const values = { ...start, dock: 24, lightRings: 2, bailGauge: 0, sideLoop: 56 };
  const descriptor = prepareHomeware("kettle", values);
  const { geometry, model } = buildHomeware("kettle", values, 1);
  // descriptor.slots binds each geometry surface range; model is the static projection; await kettle.build(values) for Gallery controls.
}
```

## Geometry and picking

- [Forge](forge.ts) authors in millimetres, +Y up, +X along elongated utensils, Z transverse. It applies the uniform scale and transverse stretch exactly once and computes normals from the quantized metre-space positions. Surface-of-revolution poles skip collapsed triangles. Swept sections transport a normal along the path; hard returns get separate cap vertices. Sheet geometry is deliberately two-sided where the back is visible.
- A root `object` owns component-local IDs in the same reference frame. Numeric suffixes address repeated features, not draw order. [Construction](construct.ts) locks slot ownership, optical response and all LOD budgets from the emitted geometry; no proxy counts as a pick. Preserve the owning object identity when combining multiple instances.
- [Finishes](materials.ts) separate substance, sRGB pigment and roughness. One draw per finish carries an exact surface partition. A tinted glass surface transmits light in the descriptor; actual refraction is not simulated.
- Calling a Gallery builder or `buildHomeware` tessellates just the requested level. Optional preparation independently visits all three levels to measure exact buffer budgets, bound them together, and validate slot consistency. The descriptor's coarse deviation is a conservative envelope diagonal, not a calibrated screen-space threshold. The static box is a broad contact proxy; it does not model cavities. No dynamic use, fracture, load certification or committed World installation is implied.

## Local checks

Run `npx vitest run tests/integration/assets/homewares.test.ts --maxWorkers=1 --minWorkers=1` from the checkout. It exercises real Gallery presets, held-out edits, deterministic typed geometry, SDK validators, slot coverage and measured LOD reduction. Leaf pages show the first close preset in Chromium/Babylon. Additional visual reviews use matching front/back CPU projections at all levels. Neither desktop run establishes physical-device performance.

## Retained controls

[Homeware operations](interactions.ts) bind the same millimetre datums as Forge to exact
emitted ranges in the live Gallery build. Only the fitted article opts in: use the
lid on the kettle, teapot or chest, uncap the tube, press the dispenser, turn
the timer over or draw the drape. The powered kettle can also switch its dock
indicators. Candles and incense have a removable flame or ember only when
the taper or stick was built. These inspectable actions do not simulate
elapsed sand, fluids, combustion or electrical loads. Native render and
preparation remain unchanged.

Run `npx vitest run tests/integration/assets/homeware-mechanisms.test.ts tests/unit/gallery-practical-power.test.ts --minWorkers=1 --maxWorkers=1` for
geometry, reversal, fit and practical-light checks across three LODs.
