# Ahsoka Tano

[Star Wars characters](../README.md) · [SDK](../../../../packages/asset-sdk/README.md) · [Motion](../../../animations/README.md)

Open **Models → Star Wars → Characters → Ahsoka Tano**. The [pack gallery](../../gallery.ts) installs [one card](gallery.ts) with the key `star-wars/ahsoka-tano`. Its dynamic import loads [AhsokaBuilder](builder.ts) when requested. A new draft is allocated for each call and the worker returns transferable draws for a single distance. No stored mesh, loader, external texture, character runtime, random seed or source rig is required. The supplied default costume served as a visual reference only.

## Controls

[Gallery fields and complete presets](gallery.ts) define the checked input. Direct callers may supply sparse overrides. Unknown fields, invalid ranges, steps and quality tiers fail before tessellation.

| Control | Range and default | Effect |
| --- | --- | --- |
| height | 1.50–1.95 m, step 0.01, default 1.71 | Scale about sole level to crown, excluding montrals |
| montrals | 0.75–1.30, step 0.01, default 1 | Tip rise above each root |
| lekku | 0.86–1.10, step 0.01, default 1 | Drop below the jaw |
| bands | 1–4, integer, default 3 | Number of cloth wraps on each upper arm |
| beadwork | Boolean, true | Circlet, temple settings and collar jewels |
| skin, iris, ivory, stripes | Packed sRGB integers from 0 to 16777215 | Independent skin, eye and crest colours |
| tunic, trim, boots, leggings | Same range | Fabric, binding, leather and leg colours |
| lod | near, mid, far, default near | Distance representation |

The **Indigo** example combines shorter lekku with taller montrals, alternate fabric and fewer fittings. All fields remain editable. Geometry quality changes tessellation at Near. The material selector independently changes iris and stripe maps from 64² to 128², 256² and 512² pixels.

## Construction and playback

[Bind landmarks](rig.ts) use right-handed millimetres, +X anatomical left, +Y up, +Z forward. The public rig and output positions are in metres. The shared Scenurgy 61-joint graph supplies the parent order, including roll leaves and three links per finger. The builder passes its absolute joints directly to `previewClips`. Idle, Walk, Run, Wave, Squat, Nod, Clench hands and T-pose belong to the animation pack.

- [Section math](geometry.ts) interpolates elliptical rings with limited Hermite tangents. Shared poles and the SDK area-normal writer avoid zero-area triangles. A parallel frame carries narrow cords along the garment.
- [Portrait](face.ts) sculpts a skull profile with smooth relief for the nose, cheeks, orbit and chin. Lids, lips and tapered facial marks conform to this surface. [Crown](headdress.ts) builds paired montrals and three tapered lekku. The lower tips progressively follow the chest while the roots stay with the skull.
- [Limbs](limbs.ts) combine articulated digits, cloth wraps and fitted leather. [Clothing](clothes.ts) shares one continuous drape field across the tunic hem, decorative panel and straps. The transition spans 308 design millimetres so the deep bend has room to fold.
- [Pigments](materials.ts) evaluate radial iris fibres, a pupil and angled stripe fields in bind coordinates. Cloth and leather use the shared weave and grain controls. Geometry and maps contain no scene lighting.

Every visible occurrence owns an SDK surface range with a stable slot, part ID, existing character type and substance. Group nodes are construction datums. Only visible ranges are pickable. Draws batch by finish. The viewer owns playback, camera, disposal and staging. This preview supplies an animated body, without a new World provider, detachable wardrobe, facial controls, simulated cloth, destruction or gameplay collision. Fitted seams and inset jewellery intentionally meet the supporting surface.

## Cost and reproduction

Measured default recipe with Standard materials. Bytes include unique geometry, skin and map buffers, excluding clip tracks, object metadata and scene resources. Construction is linear in sampled vertices, triangles and generated texels.

| Distance | Triangles | Visible ranges | Draws | Buffer bytes |
| --- | ---: | ---: | ---: | ---: |
| Near | 51,006 | 119 | 22 | 2,163,236 |
| Mid | 18,354 | 119 | 22 | 884,068 |
| Far | 7,862 | 67 | 18 | 462,404 |

Near geometry at Eco, High and Ultra measured 25,798, 70,288 and 97,314 triangles. Mid and Far keep the same cap across quality settings. Far removes small fittings, eyelid folds, seams, keyholes and studs. These figures describe desktop geometry budgets only.

Run from the root with dependencies installed.

```sh
npm exec vitest run tests/unit/ahsoka-tano.test.ts
npm run dev -- --port 5396 --strictPort
```

Open `/models.html?model=star-wars%2Fahsoka-tano` on that server. In Studio light use Scene view, the Three-quarter, Portrait and Profile camera locations, then the four orthographic sides and Perspective. The [browser test](../../../../tests/browser/ahsoka-tano.spec.ts) enters from the filtered catalogue, saves Babylon PNGs to its Playwright report, samples Walk at 44%, Run at 14% and Nod at 25%, and checks that switching LOD retains the pose. Use the repository Playwright setup with both servers available. Render evidence is delivered separately from the source branch.

The [unit tests](../../../../tests/unit/ahsoka-tano.test.ts) compare joint order with the active character pack, check joint transitions every millimetre, compare stock clips, validate semantics and budgets, and check deterministic geometry, skin and map bytes. Only tests instantiate a reference Ara draft. Discrete pose checks cannot establish clearance for every possible host-generated pose.
