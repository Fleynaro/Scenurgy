# Polar patrol

[Setting pack](../../README.md) · [Editor presets](../../wearables.ts) · [Builder controls](builder.ts) · [Integration checks](../../../../tests/integration/assets/equipment-packs.test.ts)

The cuirass exposes its indexed volumes on the chest region to independent directional mounts. This includes rib bands and the actual raised back or fin fairing, not merely the nominal thickness of the lining. Surface scuffs are optical only. [Clearance tests](../../../../tests/integration/assets/equipment-clearance.test.ts) measure the resulting load separation at each LOD.

Choose **Polar patrol • segmented armor** for the complete original procedural costume. Its nine pieces are separate providers: undersuit, helmet, cuirass, pauldrons, gauntlets, greaves, gloves, belt and boots. **Patrol • flight deck** keeps the suit, gloves, belt and boots. No source model, weapon mechanics or character implementation is required.

The body supplies bind-space landmarks and skinned surfaces in metres (+X anatomical left, +Y up, +Z forward). [Cross sections](sections.ts) measure the torso at successive heights. [Shells](shells.ts) wraps the resulting profile in a segmented plate silhouette, allowing space for a dorsal fin and measuring the crown before enclosing the head. [Limbs](limbs.ts) follows joint pairs, leaving dark flexible gaps at articulated joints. [Finishes](finish.ts) separates the coating, trim and other materials. Changing pouch count or scratches changes the corresponding geometry, not the underlying body.

The helmet reserves the eyewear slot. For a mixed species try `saurian: 0.35, lynx: 0.30, reef: 0.35`: inspect the tall rear fairing and free tail. A pure Drake’s broad crown does not fit the original closed helmet; choose the separate crest carrier below or leave the helmet off. Fitting and rigid attachment are not a simulation of moving plates.

Boot soles and toe boxes follow the foot. The ankle loop borrows the measured instep's shin/foot influence ratio, while the shaft top and cuff follow the shin. No skin, clothing or palette edits occur outside the newly built boots. Run `npx vitest run tests/unit/patrol-boot-binding.test.ts tests/integration/assets/equipment-ankle.test.ts` for [asymmetric fits at three LOD](../../../../tests/unit/patrol-boot-binding.test.ts) and [posed Babylon readback](../../../../tests/integration/assets/equipment-ankle.test.ts). This addresses the seam under ankle flexion, not arbitrary cloth collision.

Near, mid and far sample fewer profile segments and omit small details while retaining separate screen, dome and carapace ranges. Five fixed views of the assembled human measured 29,648 / 16,436 / 5,688 triangles including the body. The mixed species measured 40,456 / 20,680 / 7,140. These are bind-pose samples, not mobile budgets. Check geometry, layer conflicts and item ownership with `npx vitest run tests/integration/assets/equipment-packs.test.ts` from the repository root. True optical visibility, arbitrary animated poses and physical collision remain outside these tests.

## Opt-in crest carrier

For a full Drake, select **Patrol • crest carrier** in the Outfit editor, or remove the current helmet and equip just **Patrol • crest-fit helmet** (`star-wars.patrol.crest`). This leaves the other eight patrol items unchanged. There is no automatic substitution. Both the Polar and Classic helmet retain their original fit and refusal rules. The carrier occupies the headwear and eyewear slots. Its mask is empty: the indexed head, eyes, hair, beard, ears and crown remain present, not repainted or discarded. A long trailing growth or oversized head attachment is explicitly refused; leave the helmet off in that case.

[Carrier geometry](crest.ts) is a welded, head-rigid membrane in bind metres. Each triangle chooses a supporting plane beyond the measured head and all named growths. Moving a shared corner outward along its ray keeps every previously established separation. A single position, normal and skin stream backs six disjoint index lists: enamel `dome`, tinted `screen`, painted `brow` and `keel`, textile `seal` and `vent`. The latter is a colour region, not an open hole. The eye sockets set the optical centre. Visor height (73–122%) adjusts the latitude loops, sweep (90–164°) selects the front facets, and relief (2–14 mm) adds to the nominal 5 mm carrier depth. The shape is not selected by species name.

The support scan is limited to 48,000 indexed fitting vertices and 182 near or 114 mid/far directions. Per-LOD outputs below exclude the body and other equipment. Shared typed-array storage is counted once.

| LOD  | Vertices | Triangles |  Bytes | Minimum certified gap, Drake / Human / hybrid (mm) |
| ---- | -------: | --------: | -----: | -------------------------------------------------: |
| Near |      418 |       832 | 28,400 |                               9.59 / 10.82 / 10.91 |
| Mid  |      266 |       528 | 18,064 |                               7.66 / 10.55 / 10.47 |
| Far  |      146 |       288 |  9,904 |                               7.98 / 10.18 / 10.64 |

[Independent geometry test](../../../../tests/integration/assets/equipment-crest.test.ts): run `node_modules/.bin/vitest run tests/integration/assets/equipment-crest.test.ts --minWorkers=1 --maxWorkers=1`. Each of the nine actual fit cases checks oriented edge closure, unit winding about a live vertex and an independently sampled separating plane for **every** emitted face against the complete head convex hull. The table rounds conservative bounds down, not exact closest distances. It uses stock Human, `drake: 1`, and the blend above. Negative controls displace one shared vertex into the head, extend a crest to the tail and try the two original helmets on Drake. These checks apply in bind pose: the neck passes through the lower seal by design, and head motion, facial expressions and arbitrary other accessories are not a collision simulation.

## Native Models review

![Patrol • flight knit · Default · native Babylon HD](context-undersuit.jpg)

**Patrol • flight knit · Default** · 37,020 triangles.

![Patrol • panoramic helmet · Polar patrol · native Babylon HD](context-helmet.jpg)

**Patrol • panoramic helmet · Polar patrol** · 18,584 triangles.

![Patrol • chest and ribs · Polar patrol · native Babylon HD](context-cuirass.jpg)

**Patrol • chest and ribs · Polar patrol** · 39,756 triangles.

![Patrol • shoulder cups · Polar patrol · native Babylon HD](context-pauldrons.jpg)

**Patrol • shoulder cups · Polar patrol** · 38,364 triangles.

![Patrol • forearm cuffs · Polar patrol · native Babylon HD](context-gauntlets.jpg)

**Patrol • forearm cuffs · Polar patrol** · 38,460 triangles.

![Patrol • thigh and shin panels · Polar patrol · native Babylon HD](context-greaves.jpg)

**Patrol • thigh and shin panels · Polar patrol** · 40,476 triangles.

![Patrol • utility belt · Polar patrol · native Babylon HD](context-belt.jpg)

**Patrol • utility belt · Polar patrol** · 39,708 triangles.

![Patrol • gloves · Polar patrol · native Babylon HD](context-gloves.jpg)

**Patrol • gloves · Polar patrol** · 37,788 triangles.

![Patrol • boots · Polar patrol · native Babylon HD](context-boots.jpg)

**Patrol • boots · Polar patrol** · 35,652 triangles.

![Patrol • crest-fit helmet · Polar patrol · native Babylon HD](context-crest.jpg)

**Patrol • crest-fit helmet · Polar patrol** · 37,852 triangles.

[HD settings and reproduction](../README.md#native-models-review)
