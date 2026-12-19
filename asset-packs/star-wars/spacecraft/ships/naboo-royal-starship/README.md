# Naboo Royal Starship • J-type 327 Nubian

![Naboo Royal Starship · Theed · Royal hangar · Babylon HD, deck](hd.jpg)

With `landingGear` enabled, inspect the skids and their actual shadows beneath the polished hull. The highlights are supplied by the viewer, not painted onto the silver skin.

![Naboo Royal Starship · Departure · Babylon HD, orbit](hd-flight.jpg)

Departure retracts the legs. The plating is deliberately much darker when it reflects the dark field. The faint rim and nacelle highlights respond to the shared reflection probe and the live key, not a painted backdrop.

![Naboo Royal Starship · Theed · Royal hangar · Babylon HD, detail](hd-detail.jpg)

From the opposite flank the light stripe crosses the nose and follows the shoulder. The [shared plated finish](../../shared/plated-alloy.ts) keeps the nickel-grey metal distinct from the window panes.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

The chrome yacht at the centre of the supplied Theed hangar views is the [Naboo Royal Starship](https://www.starwars.com/databank/naboo-royal-starship), not the broad flying-wing Royal Cruiser. The default length is 76 m. The other dimensions, the hatch and landing stance are an artist's reconstruction from the two supplied views, not production drawings.

![Theed hangar configuration, from the starboard bow](royal.jpg)

## What can be reused

- **Named subject:** `star-wars:naboo-royal-starship`. **Repeatable design:** `star-wars:j-type-327-v1`. **Provider:** `star-wars:nabooRoyalStarship`, output `star-wars:RoyalYacht`. Building another yacht does not assign it the Queen's identity.
- **Standalone:** open **Models → Star Wars → Naboo Royal Starship**. The workbench calls the installed SDK operation, validates its prepared structure and actual geometry, and displays that same indexed output.
- **Composition:** the synchronous export and the pinned worker share the exact [assembly visitor](assembly.ts), [surface writer](skin.ts) and palette. Prefix every local part and surface-slot address with the instance ID when placing several children. The hangar owns its stairs and any other ground equipment; the ship supplies only a boarding lip.
- **Coordinates:** right-handed, +Y up, +Z toward the nose, starboard +X. Local origin on the deck below the mid-length datum. The reference exterior spans X = ±16 m, Z = ±38 m, within a conservative 12 m overhead clearance. The skids touch Y = 0 at X = ±3.4 m, Z = 13 m and X = ±8.87 m, Z = −14 m. The 1.65 m wide starboard lip is centred at (3.6, 3, 22) m on its outer edge. Local +Z of this socket points along ship +X. Apply the parent pose to **both** the child geometry and its anchors.

```ts
import {
  buildNabooRoyalStarship,
  decodeRoyalParameters,
  royalAnchors,
  royalConstruction,
} from "@scenurgy/star-wars-pack/spacecraft/naboo-royal-starship";

const controls = { length: 71, beam: 105, panes: 9, boarding: true };
const exterior = buildNabooRoyalStarship(1, controls); // medium, no LOD0 allocation
const { boarding, pads } = royalAnchors(controls);
const construction = royalConstruction(decodeRoyalParameters(controls));
```

## Parameters

The [parameter schema](parameters.ts) drives admission and inspector fields. All percentages except wear, polish and mullion width scale the reference drawing. Length then uniformly scales that drawing, including vertical offsets. Invalid assignments are rejected rather than silently converted to a preset.

| Control                       | Domain / default              | Effect                                                         |
| ----------------------------- | ----------------------------- | -------------------------------------------------------------- |
| `length`                      | 48–100 m / 76                 | Full stem-to-finial length.                                    |
| `beam`, `depth`               | 80–125%, 78–118% / 100        | Lateral scale and independent vertical section depth.          |
| `fullness`, `bowLift`         | 75–120% / 100; −1.5…1.5 m / 0 | Progressively widen and bend only the forward sections.        |
| `spread`, `diameter`          | 90–108%, 75–120% / 100        | Independent nacelle spacing and section diameter.              |
| `finial`, `sweep`             | 65–130% / 100; −2…2 m / 0     | Root taper of the trailing quills and outer foil sweep.        |
| `bridgeHeight`, `bridgeWidth` | 75–125%, 78–114% / 100        | Cockpit crown height and width, including glazing.             |
| `visor`, `panes`              | 76–144° / 112; 3–12 / 7       | Circumferential viewing arc and integer pane count.            |
| `mullion`                     | 9–32% / 27                    | Fraction of each angular pitch retained between panes.         |
| `landingGear`, `stance`       | on; 75–125% / 100             | Fit or remove the four splayed legs and vary lateral reach.    |
| `boarding`                    | on                            | Fit the hatch and sill, publishing the required boarding port. |
| `runningLights`, `panelSeams` | off; on                       | Paired lit cap lenses; fine near-only hull joints.             |
| `hullColor`, `trimColor`      | sRGB8 / #F2F1F0, #8D959F      | Plated skin and contrasting collar pigments.                   |
| `windowColor`, `lightColor`   | sRGB8 / #84898F, #88D9FF      | Smoked glazing tint and emissive marker hue.                   |
| `polish`, `wear`              | 0–100% / 92 and 0             | Roughness, studio light response and surface patina.           |
| `lod`                         | near / mid / far              | Gallery-only representation choice; not a saved design edit.   |

## Construction and limits

[Hull](hull.ts) lofts 17 elliptical stations. Slope-limited Hermite curves round the prow and blend a thick keel into thin outboard shoulders. The flight deck and its fitted panes use the same roof equation. [Nacelles](nacelles.ts) pairs two independent revolved shells, fore and aft collars, caps and finials with swept foils. [Gear](gear.ts) supplies actual skid surfaces and the starboard access frame.

[Construction](construction.ts) preserves parent-local poses, optical slots, one boarding attachment, and 32 compound contact proxies in the reference pose. Proxies approximate the silhouette; picks use the indexed surface ranges, not the boxes. The 48 reference owners include individual windows, seals, struts, shoes, collars and panel joints. The figure is a **static exterior** on a kinematic body: no cabin, traversable hatch, folding animation, load certification or breakage simulation. The dark, backed glazing is optically opaque. Silver has no painted studio reflections. The renderer supplies highlights from the current view, normals and PBR finish.

| Reference LOD | Triangles | Vertices | Buffer bytes | Draws | Exact pick owners | Triangle ceiling |
| ------------- | --------: | -------: | -----------: | ----: | ----------------: | ---------------: |
| Near          |    28,624 |   17,188 |      808,048 |     6 |                48 |           32,000 |
| Medium        |     9,992 |    6,593 |      300,408 |     5 |                44 |           12,000 |
| Far           |     2,480 |    2,003 |       88,024 |     4 |                33 |            3,500 |

Only the requested level is generated. Mid removes hairline joins, far also omits gaskets and strut sleeves. Surviving part IDs, the sill transform and contact proxies stay fixed. The fully equipped 12-pane configuration measured 29,424 / 10,396 / 2,556 triangles. Buffer sizes count actual positions, normals, linear tints and indices, not JS object overhead. No mobile GPU performance claim.

![Near, medium and far, followed by Departure, Ceremonial trim and Service berth](variants.jpg)

## Reproducing the checks

Run `npx vitest run tests/integration/assets/naboo-royal-starship.test.ts` from the repository root. The suite checks the real catalog, cold rebuilds, SDK geometry and budget rejection, actual first-hit rays from both sides and skids against the datum, named presets, and field extrema. Run the client locally and choose `/models.html?model=star-wars%2Fnaboo-royal-starship`. Select **Theed · Royal hangar**, disable Grid for the close-up or leave it on for the sheets, then use **Camera angle** and **Save PNG**. The images here are actual workbench captures from Chromium/SwiftShader, framed and compressed for the repository; no imported ship mesh or texture.

![Perspective, front, overhead, port, stern and underside inspection](views.jpg)


A separate drive circuit controls the small optical annuli around the existing aft finial roots. This preserves the chrome nacelle silhouettes and does not attach engine output to the optional forward navigation lamps.
