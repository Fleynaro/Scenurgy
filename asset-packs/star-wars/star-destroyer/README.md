# Imperial Star Destroyer

The [builder](builder.ts) fabricates a repeatable Imperial fleet member. The three supplied views establish the shallow diamond at the stern, the stepped island under a T-shaped bridge and an illuminated recess behind the keel. Dimensions other than the nominal 1,600 m length are estimates from those views. No film still, painted window map or imported ship mesh ships with the builder.

## Drawing and controls

[Layout](layout.ts) uses right-handed metres about mid-length. Forward is +Z, dorsal is +Y and port is −X. The transom sits at −740 m. The three largest nozzle lips reach −800 m and the prow reaches +800 m. [Hull construction](hull.ts) sweeps four planar quadrants, each with a 0.205 transverse fall and a 0.062 longitudinal fall per metre. Exact longitudinal breaks allow the underside to stop at the two bay mouths. The recessed belt connects the upper and lower edges. The [writer](mesh.ts) scales all positions uniformly at the end.

| Input | Range and default | Effect |
| --- | --- | --- |
| length | 800–2,400 m, default 1,600 | Scales hull, circular sections, contacts and dock position together |
| hangarOpen | 0–100%, default 100 | Changes the main hangar's clear width from zero to 148 m at reference length |
| panelDensity | 0–100%, default 85 | Controls optional access plates and relief on the island |
| engineGlow | Boolean, on | Lights the three main bells. The four smaller throats remain dark |
| runningLights | Boolean, on | Powers windows, beacons and the lamps on both gantries |
| seed | Gallery values 1–99,999, default 1,729 | Drives repeatable panel sites without moving structural anchors |

A [bay](bay.ts) leaf reaches from 0.74 times the opening percentage to 79 m from the keel. The last 5 m stays in its guide. Closing the bay covers the lamps and ceiling. The smaller shuttle recess stays open. The [command island](terraces.ts) follows the local armour slope through three receding decks. [Bridge](bridge.ts) wings share a tapered pylon and support the two independently named faceted domes. [Drives](drives.ts) revolve axial sections through the outer housing, rolled lip and recessed throat. The [transom](transom.ts) joins them to the sloped armour.

## Semantic and physical evidence

[Construction](construction.ts) provides 62 stable part IDs at all levels. Each shaft owns a nozzle and emitter. The bridge owns wings, glazing and the aerial. The bay has separate leaves, gantries, lamp banks and roof. Repeated strips and trim belong to the relevant structural bank. Each drawn index range resolves through a slot to its owner, alloy or lens, appearance and opaque optical response. Lighting changes finishes only. The range table preserves more detail than the inspector's shared draw name.

The kinematic exterior uses 126 primitive contact proxies. Strip approximations can differ from sloped plating, especially at the bow. Both mouths remain free of hull contact. Door proxies track their own moving edges. The required dock datum stays at the roof centre, 20 m above the midplane at Z = 93.5 m. These contacts do not drive recognition. The public port carries a geometric reference only. There is no automatic docking, traversable ship interior, damage simulation or flight logic.

## Verification

Each request builds just one level. Near retains fine service racks, panel lips and radial seams. Medium shortens the lists of station samples, simplifies gallery frames and merges close metal tones. Far keeps the mouths, shutters, lights, tower, seven drives and essential axial profiles with fewer radial sectors. The declared triangle ceilings are 50,000, 23,000 and 8,500. Each budget allows 78 bytes per independent triangle. Scale and contacts stay fixed.

The initial local sweep exercised 101 parameter combinations per level. No SDK validation failures occurred. The first fleet build used 45,662 / 15,084 / 4,102 triangles across 42 / 37 / 25 draws. At level zero 246 ranges resolved to 62 distinct owners. Chromium inspection covered perspective, both sides, both ends and both vertical views plus identical perspective framing at all three levels. A second pass checked the bridge, stern and illuminated well up close. The deeper shadows between the superstructure tiers and the blue annuli remain legible. Distant cladding is visibly simpler. Software rendering on a desktop does not establish mobile frame time.
