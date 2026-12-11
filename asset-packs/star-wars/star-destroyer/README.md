# Imperial Star Destroyer

The [builder](builder.ts) fabricates a repeatable Imperial fleet member. The three supplied views establish the shallow diamond at the stern, the stepped island under a T-shaped bridge and an illuminated recess behind the keel. Dimensions other than the nominal 1,600 m length are estimates from those views. No film still, painted window map or imported ship mesh ships with the builder.

## Drawing and controls

[Layout](layout.ts) uses right-handed metres about mid-length. Forward is +Z, dorsal is +Y and port is −X. The transom sits at −740 m. The three largest nozzle lips reach −800 m and the prow reaches +800 m. [Hull construction](hull.ts) sweeps four planar quadrants, each with a 0.205 transverse fall and a 0.062 longitudinal fall per metre. Exact longitudinal breaks allow the underside to stop at the two bay mouths. The recessed belt connects the upper and lower edges. The [writer](mesh.ts) scales all positions uniformly at the end.

| Input         | Range and default                      | Effect                                                                       |
| ------------- | -------------------------------------- | ---------------------------------------------------------------------------- |
| length        | 800–2,400 m, default 1,600             | Scales hull, circular sections, contacts and dock position together          |
| hangarOpen    | 0–100%, default 100                    | Changes the main hangar's clear width from zero to 148 m at reference length |
| panelDensity  | 0–100%, default 85                     | Controls optional access plates and relief on the island                     |
| engineGlow    | Boolean, on                            | Lights the three main bells. The four smaller throats remain dark            |
| runningLights | Boolean, on                            | Powers windows, beacons and the lamps on both gantries                       |
| seed          | Gallery values 1–99,999, default 1,729 | Drives repeatable panel sites without moving structural anchors              |

A [bay](bay.ts) leaf reaches from 0.74 times the opening percentage to 79 m from the keel. The last 5 m stays in its guide. Closing the bay covers the lamps and ceiling. The smaller shuttle recess stays open. The [command island](terraces.ts) follows the local armour slope through three receding decks. [Bridge](bridge.ts) wings share a tapered pylon and support the two independently named faceted domes. [Drives](drives.ts) revolve axial sections through the outer housing, rolled lip and recessed throat. The [transom](transom.ts) joins them to the sloped armour.

## Semantic and physical evidence

[Construction](construction.ts) provides 62 stable part IDs at all levels. Each shaft owns a nozzle and emitter. The bridge owns wings, glazing and the aerial. The bay has separate leaves, gantries, lamp banks and roof. Repeated strips and trim belong to the relevant structural bank. Each drawn index range resolves through a slot to its owner, alloy or lens, appearance and opaque optical response. Lighting changes finishes only. The range table preserves more detail than the inspector's shared draw name.

The kinematic exterior uses 126 primitive contact proxies. Strip approximations can differ from sloped plating, especially at the bow. Both mouths remain free of hull contact. Door proxies track their own moving edges. The required dock datum stays at the roof centre, 20 m above the midplane at Z = 93.5 m. These contacts do not drive recognition. The public port carries a geometric reference only. There is no automatic docking, traversable ship interior, damage simulation or flight logic.

## Verification

Each request builds just one level. Near retains fine service racks, panel lips and radial seams. Medium shortens the lists of station samples, simplifies gallery frames and merges close metal tones. Far keeps the mouths, shutters, lights, tower, seven drives and essential axial profiles with fewer radial sectors. The declared triangle ceilings are 50,000, 23,000 and 8,500. Each budget allows 78 bytes per independent triangle. Scale and contacts stay fixed.

Measured at seed 1,729, 1,600 m, 85% panel density and fully open doors. Buffer bytes count positions, normals and indices once per provider batch.

| Level  | Triangles | Vertices | Buffer bytes | Draws | Slot ranges | Parts |
| ------ | --------: | -------: | -----------: | ----: | ----------: | ----: |
| Near   |    45,074 |   91,182 |    2,458,812 |    42 |         252 |    62 |
| Medium |    15,228 |   30,860 |      832,008 |    37 |         226 |    62 |
| Far    |     4,198 |    8,624 |      232,164 |    25 |         129 |    62 |

The [finish table](materials.ts) reserves only coatings that the relevant kind of component may use. This brought the default construction record from 603 bindings to 286 and from 129,233 to 81,958 UTF-8 bytes in compact JSON. Each draw retains its original surface ranges.

The local sweep exercised 101 combinations per level. It covered every integer door opening, both ends of the length and density ranges, varied seeds and independent lighting states. The highest observed counts were 46,984 / 15,600 / 4,232 triangles. All 303 builds passed SDK validation. These are sample maxima. Software rendering on a desktop does not establish mobile frame time.

Run `npm run test:builder -- --provider star-destroyer` for the [ship fixtures](../../../tests/integration/assets/star-destroyer.test.ts). The five cases check transverse sections, the port, door travel and contact clearance, bridge and drive hits, appearance-only changes, replay, budget refusal and cancellation. Run `npm run test:builder -- --case star-destroyer/hangar` for the isolated bay check.

## What if only the port side is visible?

The opposite side stays in the recipe. A ray first touches the facing side, whether both rails share one finish or use different ones. The central dock is behind the closed leaves even though its datum remains at the roof. Use the first visible surface and its range binding. Reading the part inventory alone would disclose hidden components.
