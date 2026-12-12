# Commercial and public buildings

[Buildings](../README.md) · [Builder requirements](../AGENTS.md) · [Asset SDK](../../../packages/asset-sdk/README.md)

The [parameter domain](parameters.ts) describes one urban building or a group on a single site. Sparse requests are expanded before preparation. Unknown keys, invalid choices, nonfinite measurements and fractional counts are rejected. The [field helpers](fields.ts) preserve literal choice unions. Inspector steps constrain editing while direct continuous inputs may have finer resolution. Style weights are independent and can sum to more than one. The domain is shared by the three design operations.

- [Facades](facade/README.md) place wall apertures and relief around reserved entrances and partition stops.
- [Interiors](interior/README.md) plan the public crossing, empty rooms and vertical wells.
- [Roofs](roof/README.md) support the crown on the terminal floor profile.

The common invariant is a fixed circulation zone inside moving floors. An asymmetric pair of counter-twisted towers with a common podium, a skybridge and a glazed court should preserve an aligned, supported crossing. Changing the street name, seed, use or era cannot be a reason for a different circulation algorithm. A solid placed across that crossing must fail the clearance test.

Run `npx vitest run tests/unit/commercial-parameters.test.ts` from the project root to check scalar admission against the same inspector and model-prompt contracts. Registration, geometry and rendering are separate from parameter admission.

## Design studies

External references inform proportion and structure only. The generator uses no downloaded models or facade bitmaps.

- [Rome, Pantheon](https://direzionemuseiroma.cultura.gov.it/en/pantheon/) for the portico and the relationship of a dome to a drum.
- [Milan, Galleria Vittorio Emanuele II](https://www.milano-italia.it/en/places/galleria-vittorio-emanuele-ii) for the scale of covered retail walks and glazed vaults.
- [Paris, Centre Pompidou](https://www.centrepompidou.fr/en/centre-pompidou-is-transforming-itself/an-iconic-architecture) for legible outer structure.
- [Abu Dhabi, Al Bahr Towers](https://facademap.cbe.berkeley.edu/building/al-bahr-towers/) for geometric sun screens. The model uses static shading.
- [Shanghai Tower](https://www.gensler.com/projects/shanghai-tower) for varying section, taper and rotation about a fixed core.
- [Singapore, Marina Bay Sands](https://www.arup.com/projects/marina-bay-sands-integrated-resort/) for shared facilities and elevated connections between separate towers.

[Massing](massing.ts) builds a row of convex sections. An L adds a deep return at one end, a U at both ends, and a comb at alternate bays. Compound forms join at grade. Each floor can rotate, translate, flare, pinch, step or oscillate independently of the vertical circulation zone. The hull includes the fixed 22 × 18 m core when occupied and straight docking faces on selected bridge landings. The clearance between towers is measured after deformation. [The profile tests](../../../tests/unit/commercial-massing.test.ts) check 140 combinations against the edge half-spaces.

[Connections](links.ts) span adjacent wall faces at their common finished floor height. Each podium level has a full-depth hall. Elevated walks occupy narrower floor bands. Adjacent cores must share the same landing records. The [link test](../../../tests/unit/commercial-links.test.ts) measures the endpoints of all five decks between two unequal twisted stacks, including their cutaway.

[Materials](materials.ts) assign substances separately from paint. Six swatches blend in artist sRGB space or take manual colours. Luxury changes polished stone and trim. Technology adjusts glass clearcoat and accent emission. Abandonment attenuates power quadratically and adds distinct glass, steel and mineral wear. The [material matrix](../../../tests/unit/commercial-materials.test.ts) checks every role and style at both ends of the wear scale. [Seed derivation](variation.ts) scopes per-occurrence noise to the installed provider version, world seed and feature identity.

[The 36 design studies](examples.ts) are editable data. They cover all 13 uses, from a single shop to civic groups, occupied shopping galleries, hotels and skyline studies. The [admission test](../../../tests/unit/commercial-examples.test.ts) checks every preset against the exact slider intervals and the SDK decoder.

[Survey](survey.ts) operates in right-handed metres with Y up and +Z toward the street. A signed edge projection excludes partition ends from glazing. Floor plates cover the hull of the adjacent envelopes. A marked portal reserves an actual interval in the support wall. The common plan drives exterior window placement at every level. Only Near emits occupied interior geometry. An exterior roof light still has an aperture under its glass on all three levels. The workbench can remove upper floors without modifying the sealed recipe.

[Construction](construction.ts) supplies the [shared compiler](../construction.ts) with the tower schedules. ID paths descend through a wing, storey, wall, window and pane or through an interior, lobby, stair and tread. Solid stock yields oriented boxes. Floor contact strips conservatively approximate the boundary after subtraction of holes. Only buildings with interiors advertise entry ports. Support is a level site charged at a nominal 5 kN per gross square metre. The physical assembly is static and has no fracture simulation.

Run `npx vitest run tests/unit/commercial-survey.test.ts` to validate the reference hierarchy for every study, vary style geometry at fixed colour and inspect the differences between cutaway and external representations. Initial Babylon inspection of the office helix, mall, paired hotel, civic hall, rotunda and L-shaped customs building used perspective and five orthographic views at Near, Mid and Far.

## Asset SDK

[CommercialBuilder](builder.ts) implements the stateless worker contract. [linkCommercial](index.ts) admits the exact Buildings 1.2 pin. The earlier housing catalogs stay installed for replay. The immutable recipe includes every validated control and the variation word. Resolve the operation by `buildings:CommercialBuilding` and `buildings:commercial` in the common registry. Pass scalar construction assignments under `params`. The seed and feature belong to the worker envelope. View settings are excluded. The worker reports invalid inputs, cancellation, unsupported levels, insufficient site bounds and exhausted budgets separately. A committed recipe retains the same contacts across visual levels. Public tests use the host observation path and a separately linked cold worker.

The ownership chain includes the functional wing use, such as a market hall, hotel or bank. It is a construction label, never a guarantee that an observer has recognised that use. Glass has distinct transmissive slots and solid contacts. A broken pane loses both its shape and its contact. The [independent site probe](../../../tests/unit/commercial-crossings.test.ts) traverses the occupied circulation network using measured box poses. The [registry probe](../../../tests/integration/assets/commercial.test.ts) checks indexed display and threshold hits on all three levels, including a closed-door control.
