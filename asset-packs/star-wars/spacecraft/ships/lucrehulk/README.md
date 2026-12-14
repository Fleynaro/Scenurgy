# Lucrehulk-class battleship

![Docked Trade Federation ship over the limb of a planet, Babylon HD](hd.jpg)

Open **Models → Star Wars → Vehicles → Lucrehulk-class battleship**. One builder creates the carrier, the spherical Core Ship, or both. The default 1,137 m ring **diameter** matches the [Venator](../venator/README.md) **length** for fleet staging. For a much larger hull choose **Trade Federation · full beam**, using the 3,009 m width in the [Star Wars Databank](https://www.starwars.com/databank/trade-federation-battleship). The other proportions are editable working dimensions guided by the five supplied views.

![Blue Separatist livery and fleet markings in the same camera](fleet.jpg)

The seven [presets](gallery.ts) are ordinary editable assignments. **Trade Federation** and **Separatist fleet** demonstrate different plating and fittings. **Release** lowers the module below the ring with the gear partly unfolded. **Core Ship · transit** and **Core Ship · landed** omit the carrier. **Open berth** omits the module. **Trade Federation · full beam** changes the size as well as the markings.

## Hangars and coupling

![The two arm ends seen through the bow gap](front.jpg)
![Looking through the starboard entrance along its curved landing deck](hangar.jpg)

The [ring](ring.ts) sweeps a bevelled section around the open centre. Each [hangar](hangar.ts) starts at a cut end of the ring, between the protruding upper and lower docking trunks. The end face deliberately omits the opening. Follow the deck markers around the arc to the rear bulkhead. Side walls, roof, floor and coarse collision volumes share the same radii. Bays are empty, not pictures of rooms or entrances to a generated interior level.

![Afterbody with the arm, three recessed drives and a blue livery](stern.jpg)
![The separated Core Ship below the ring, gear at 0.64](release.jpg)

+Z points through the gap, +X to starboard, +Y up. The origin is the ring centre. From `release = 0` to `0.25`, the aft collar retracts while the sphere stays at the origin. The remaining travel lowers the module along −Y by up to 42% of the beam. For a free-standing Core Ship use `ring: false`: its origin then stays at the centre of the sphere, regardless of the separation slider.

## Docking under Flight damage

At zero release the capped **seat** of the wider arm touches the smaller socket on the sphere. Damage uses that real contact, not a permanent relationship to the ring. A shallow mark keeps the joint intact. A complete break releases the remaining Core Ship as a moving assembly, including its window strips, raised repair patches, command tower and landing gear. The [drawing projection](docking.ts) gives offset coatings a local parent without making them load-bearing. A core that has already separated cannot be pulled loose a second time by damage to the arm. [Native geometry checks](../../../../../tests/integration/assets/lucrehulk-fracture.test.ts) cover all three detail levels and both sides of the joint.

The ring and Core Ship expose [crushed cellular stock](../../../../../apps/client/gallery/rendering/honeycomb.ts). The same spatial pattern continues across subsequent cuts without additional texture images. The hangar's inward-facing ceiling and deck bound actual empty space. The [native roof probes](../../../../../tests/integration/assets/ship-section-materials.test.ts) must see both the exposed ceiling edge and the original floor below it, never a wall across the passage.

## Service galleries and rim

![Looking across the docked core towards the inner wall](ring.jpg)
![Staggered service panels, two lens colours and vent blades on the inner arc](inner.jpg)

The [same low-relief kit as the Venator](../../shared/service-surface.ts)
works on chords instead of a straight wing. The five inner deck bands
have no tall ribs. Each chord carries its own offset sleeves, recessed
housings, clamps and occasional grouped lights. The outer lip bounds
a shallower two-deck strip. Its **12** single supports in the default
pose replace 104 equally spaced individual posts. Their angular spacing
varies with the **Plate layout seed** and **Inner sectors per arm**;
the opening and docking planes do not move.

![Outer belt with intermittent supports under the raised rim](exterior.jpg)

Compare the [same inner wall with the circuits off](quiet.jpg). The
bays and cool service lenses share `beaconLight`; the warm signal
clusters use `windowLight`. Geometry and camera do not change, and
the surrounding metal has no emissive component.

## Landing the module

![Stowed in transit, no open leg pockets](well.jpg)
![Same module and camera with gear at 0.68](transit.jpg)
![Fully extended on the shared deck stage](landed.jpg)
![Curved fairings, twin struts, hinge pins, ankle links and sole plates](gear.jpg)

The [Core Ship](core.ts) is built once, with the same part names in every assembly. Set `gear` independently of `release`. At zero, curved fairings close the actual holes in the lower shell and no hidden legs are emitted. As the covers rotate, the pockets and linkages appear. The knees start extending after 0.28 travel, followed by the lower struts and feet. At 1 the shoe bottoms are coplanar. Place the module on a horizontal surface by subtracting the Y coordinate of any sole from the surface height. This is a generated pose, not an animation, load rating or flight simulation.

```ts
import {
  decodeLucrehulkParameters,
  lucrehulkAnchors,
  lucrehulkConstruction,
} from "@scenurgy/star-wars-pack/spacecraft/lucrehulk";

const p = decodeLucrehulkParameters({ ring: false, legs: 9, gear: 1, clearance: 23 });
const assembly = lucrehulkConstruction(p);
const sole = lucrehulkAnchors(p).find(({ id }) => id === "core.leg0.sole");
const originAboveGround = sole ? -sole.position[1] : undefined;
```

[Attachment frames](construction.ts) are in metres. `berth` and `socket` coincide when docked. The deck ports are `port.threshold` and `starboard.threshold`. Every fully deployed shoe has a `core.legN.sole` locator. No sole is offered in an intermediate pose. Collision uses kinematic proxies, not visual triangle picking or a support solver. The provider is linked with `lucrehulkInspectionManifest()` and `linkLucrehulk(pin)` in Models. This does not change old saves or the installed World catalog.

## Controls

The [schema](parameters.ts) supplies 46 controls plus a separate `lod` selector. Poses accept finite fractions from 0 to 1 (0.01 slider increments). Other numbers are integers. ‰ denotes thousandths of the ring diameter, even for the standalone module. Pickers accept packed sRGB values 0…0xFFFFFF.

| Group            | Fields                                                                                                                                                                                              |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Assembly         | `diameter` 620–3500 m, `ring` and `core` toggles (at least one), `release` 0–1.                                                                                                                     |
| Core             | `radius` 108–146‰, `mast` 70–124%, `crossbar` 64–130%, `reflectors` toggle, `corePaint` 0–100%.                                                                                                     |
| Landing carriage | `gear` 0–1, `legs` 6–12, `padReach` 91–107% and `clearance` 12–27% of the core radius, `shoe` 75–126% width, `fairingSwing` 36–43°.                                                                 |
| Carrier          | `gap` 28–54°, `inner` 243–291‰, `height` 54–75‰, `dishes` 0–6 and `galleryCount` 16–36 per arm; `detailSeed` 0–65535, `repairs` and `beltPaint` 0–100%, `rays` 2–8 bars per arm, `insignia` toggle. |
| Bays             | `bayWidth` 40–61% of arm width, `bayHeight` 23–39‰, `depth` 84–171‰ along centreline, `claws` 1–4, `reach` 64–119%, `stripes` 3–12 markers per side.                                                |
| Stern            | `towers` toggle, `driveSize` 80–110%, `sockets` 85–121% of the coupling diameter.                                                                                                                   |
| PBR finishes     | `enamel`, `repair`, `trim`, `accent`, `lens` (bay and gallery beacons), `signals` (warm windows), `throat` (drives). Independent `wear` and `polish` 0–100%.                                        |
| Lighting         | `beaconLight`, `windowLight`, `driveLight` 0–100%. Only fixture materials emit. No illumination, lamp spill or shadows are baked into plating.                                                      |

## Native inspection

| View               | Triangles | Geometry bytes | Model batches |
| ------------------ | --------: | -------------: | ------------: |
| Default · near     |    33,362 |      1,857,468 |            12 |
| Default · mid      |    13,586 |        767,916 |            12 |
| Default · far      |     4,100 |        235,320 |            11 |
| Separatist · near  |    33,102 |      1,829,316 |            15 |
| Release · near     |    38,002 |      2,150,652 |            12 |
| Landed core · near |    11,342 |        668,004 |            10 |
| Stowed core · near |     6,702 |        374,820 |             8 |

![Mid LOD from the default camera](mid.jpg)
![Far LOD with major silhouettes and openings retained](far.jpg)

The default has 959 parts and slots. Near, mid and far expose 959, 617 and 96 owners respectively, grouped by finish. Picking traces a batch range to its slot and then its owner, such as `starboard.hangar.deck` or `core.leg0.shoe`. Medium keeps the main faces, supports and end lenses of each cluster. Near uses 636 fewer triangles than the former grid, at the same 12 model batches. Far drops small fittings and reduces radial subdivisions, retaining the openings, coupling and deployment pose. The recipe limits are 50,000 / 26,000 / 10,300 triangles.

Checked 20 native Babylon / Chromium frames with the [camera plan](hd-review.json), seed 739. The shared Orbit stage changes to Deck for an isolated Core Ship at full deployment. At the same default near pose, Eco (1365 × 768, 512² shadows, 2× anisotropy), Standard (1536 × 864, 1024², 4×) and HD (1536 × 864, 2048², 8×) all used 12 model draws, one shared sky draw and no ship-specific image maps. Fine detail comes from panel geometry, seeded repairs and procedural PBR surfaces. The stage sky used 21,844 bytes and the Standard/HD probe 32,760 bytes. These are local geometry and renderer checks, not mobile frame-time measurements.

Reproduce from the repository root with a fresh directory:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs /tmp/lucrehulk-review asset-packs/star-wars/spacecraft/ships/lucrehulk/hd-review.json
npx vitest run tests/integration/assets/lucrehulk.test.ts tests/integration/assets/service-surface.test.ts
```
