# Junctions and interchanges

[Roadway](../README.md) · [Network schema](plan.ts) · [Three complete graphs](examples.ts) · [Builder](index.ts) · [Tests](../../../../tests/unit/routes/interchange.test.ts)

![Actual four-ramp highway, five-way mixed street and elevated contour ring](layouts.jpg)

Open **Models → Routes → Junctions & interchanges** (`/models.html?model=routes%2Finterchange`). Change the **Director graph** JSON, apply the JSON, then press **Regenerate**. The default **Four-ramp diamond** connects ten individually named links at four hubs. The express lanes climb eight metres and cross a lower street, with four elevated curved ramps. At the central crossing there is deliberately no junction, ramp or support in the lower road. The **Five-way market** mixes widths and walking strips. **Hillside orbital** closes a curved loop at four different nodes. All examples are plain input to the same builder.

## Authoring and ownership

`buildInterchange(graph, edits?, lod?, signal?)` takes the [same material and strip controls](../section.ts) as one road. The editable graph replaces the single alignment fields. Each link can override dimensions, markings and wear by its own `section`. Colour and substance are shared, not copied into a disconnected appearance system. Stable identifiers start with an ASCII letter, followed by at most 22 letters, digits, underscores or hyphens.

```json
{
  "nodes": [
    { "id": "plaza", "at": [0, 0, 0] },
    { "id": "west", "at": [-52, 0, -3] },
    { "id": "hill", "at": [47, 4, 8] },
    { "id": "south", "at": [10, 0, -41] }
  ],
  "edges": [
    { "id": "gate", "from": "west", "to": "plaza", "bend": -12 },
    { "id": "rise", "from": "plaza", "to": "hill", "section": { "lanes": 3 } },
    { "id": "spur", "from": "plaza", "to": "south", "section": { "lanes": 1, "walkLeft": 0 } }
  ]
}
```

- Node `at` is XYZ metres in a single local frame, each coordinate within ±1024 m. A degree-one node is an external socket. A shared node owns a level junction surface. Optional `setback` (0.2–150 m) sets the incident trim along the original arc. Without one the radius follows the widest arm and tightest angular gap. Optional `footY` locates a central vertical shaft below the platform. Use a distinct anchor per elevation.
- Edge `from` and `to` give the direction for lateral offsets and rise. They do not imply one-way traffic by themselves. `bend` (±210°, default 0) is the signed deflection of the full plan arc between the two anchors. Joining segments can produce changing curvature; a complete turn uses several edges. The [planner](plan.ts) integrates and trims the arc, then recomputes a smooth vertical ramp on the remaining interval, with level ends. Road section `lanes`, width, shoulders, sidewalks, markings, erosion and seed overrides are enumerated in `sectionKeys` there. Other fields are rejected rather than ignored.
- Optional edge `oneWay: true` declares travel from `from` to `to`. It resets the shared opposing fraction to zero and rejects any contradictory local `section.opposing`. With stripe paint enabled, forward arrows follow the actual curve and grade in each lane, clear of zebra crossings. Short strips without room and damaged bays omit the mark; `section.stripe: 0` suppresses all paint. Neither arrow nor edge paint adds wheel contacts. No width, bridge, or sidewalk implies one-way travel.
- An explicit `bridge` object under an edge adds a real [deck, beams, footings and edge hardware](../../bridges/README.md). `structureKeys` in [plan.ts](plan.ts) lists the allowed independent dimensions. A bridge expects equal sidewalk widths on both sides; a lateral adapter or a separate approach is needed for an asymmetric strip. Network bridge colours use the shared structural palette. Full standalone deck controls, including masts and stays, remain in the separate bridge workshop. A road without a bridge cannot sail over an unrelated crossing.
- At each hub [the apron provider](hub.ts) orders trimmed sockets by angle, builds the travel fan, connects raised sidewalk strips and closes exposed outer fascia. One-sided sidewalks taper instead of being falsely reported as through paths. An obtuse reflex sector is subdivided to avoid folding. Every incident wheel and walkable strip is surveyed independently against actual positive-facing contact edges on **both** owners. [The verifier](verify.ts) unites measured intervals, testing support across the complete width, including height and transverse gaps. External ports remain distinct from consumed internal seams.
- Swept hull cells are tested for strict plan overlap, not just centre-line intersections. Shared end edges have no area. When two routes project onto each other, `clearance` (0.5–20 m, default 4.5) requires vertical separation above the lower envelope. The search reserves the soffit, girder flanges, transverse bearing cap and shaft footwear. The returned `gaps` lists the minimum surveyed envelope gap per separated pair. These are geometric checks on the module, not certification of terrain, load capacity, actual vehicle manoeuvres or World placement. Bulky structures and shafts may be conservatively refused. No moving traffic, lane-routing graph or auto-siting of a city is implied.

## Inspection and limits

![Diamond joint coverage, elevation profile and comparable detail levels](inspection.jpg)

The example graphs were captured from **Models**, Chromium/SwiftShader, **Day**, grid off, **Save PNG**. Near / medium / far triangle counts: diamond **43,314 / 25,526 / 21,862**; market **3,321 / 2,833 / 2,595**; ring **6,982 / 5,074 / 4,526**. Fixed contacts and surviving IDs are independent of optional hardware and surface ornament. No mobile performance claim.

The gallery accepts a 32 KiB JSON document. Each assembly is bounded to 96 nodes, 128 links, 16 arms per junction, 4,096 survey bays and 500,000 overlap candidates, plus [geometry and semantic budgets](../../core/skin.ts). Split a larger system at named external sockets; validate those sockets instead of joining arbitrary coincident projections. A folded radius, buried footing, missing connector, excessive slope, overlap or exhausted budget refuses the candidate rather than silently moving it. A refusal does not prove every alternative layout impossible.

Run `npm exec vitest run tests/unit/routes/interchange.test.ts`. Tests check an unseen fork, support and headroom failures, projected collisions away from centre-lines, a deliberately missing piece of a connection, independent triangle probes across an actual ramp and raised sidewalk mouth, complete network captures at each LOD and a two-layer probing ray at the crossing.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Junctions & interchanges · Four-ramp diamond**

![Junctions & interchanges, Four-ramp diamond, rendered in the asset inspector](../../previews/hd/interchange.jpg)

### Raised tram approaches in Vector World

World's private native projection can pass already-certified raised-rail
arms. Their original exterior cross-section and walk sockets are retained;
instead of an aggregate motor socket there are two measured single-lane
sockets. A physical central guideway replaces the inner asphalt, including
the cut of a compatible dry two-mouth bend. Existing high cross streets and
standalone editable Routes documents still use the ordinary roadway graph.
