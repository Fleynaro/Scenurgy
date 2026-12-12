# Survey viewport

[Rendering](../README.md) · [Construction stock](../../../../asset-packs/settlement/builders/site/README.md) · [Worker projection](../../compute/site/README.md)

The player uploads completed material batches through [openSiteView](index.ts). Each Babylon mesh retains its source triangle table, and picking looks up the actual hit's owner and local part. The [daylight projection](../atmosphere/README.md) supplies the sun, moon and hemispheric fill. Shadows are cached between significant solar rotations. Lamp finishes brighten through dusk without inferring an electrical state or adding a light per lamp. The backdrop only receives shadows. Metre-space [surface detail](surface-detail.ts) adds filtered grain to exposed soil, timber and water. All finishes, native buffers, input listeners, resize observation and render loop belong to the returned lease.

Drag to orbit, scroll or pinch to zoom, and right-drag to pan. The canonical side and top views use orthographic projection. Object framing uses the extents of the emitted stock. Asset IDs, camera focus and row-strip order have independent lifetimes.

In free flight the [inspection reader](inspection.ts) resolves each material-local face to its placed owner and outlines that owner's measured extent. A landscape pick highlights the selected surface range. Grid cells retain the survey's corner origin. Hit and placement coordinates use the centred, Y-up viewport frame, including the actual offset and rotation of paired stock.

## Walking and sight

[Grounded exploration](traversal.ts) is a separate, on-demand player mode. Use **Walk on ground**, WASD or the four touch controls to move, and drag to look. **Inspect ahead** traces a bounded ray from the actual first-person eye. Returning to orbit clears held input and restores the inspection camera. Native allocation and receipt extraction have explicit lifetime fences; disposal releases controls, query capsule, bodies, shapes, camera and listeners.

[Surface readback](physical-surfaces.ts) checks the full reference-detail row receipt and stock membership against the committed site, then selects the pack-declared solid and opaque triangles independently. Rigid glazing blocks a body while the sight ray can reach the surface behind it. Water contributes visible surfaces without supporting the actor. A distance-bounded forward ray tests actual front and back faces and reports the nearest opaque construction surface. This is a local inspection result; character recognition, disclosure and persistent observations belong to the perception system.

[Native ground](native-ground.ts) installs every eligible solid in the dedicated, right-handed Havok scene. The existing [grounded controller](../../physics/traversal/README.md) performs an upward support-normal check and upright capsule sweep at each fixed input step. Starting at a nominal entrance or road is only a proposal; native support, slope and clearance determine which pose can be used. The complete survey bounds determine the movement domain. A foreign body, missing coverage, cancelled lease or retired backend revokes local readiness. Very large realizations above 600,000 source triangles and incomplete or reduced-detail strips retain orbit mode. This viewer measures local contact from the committed recipe at activation; a separately pinned durable collision asset is a different World contract.

![The same one-metre crossing from orbit and a grounded camera](crossing.jpg)

This production Chromium capture uses site edition 1.2, seed 92, an 11 × 11 survey at one metre per cell and 4 m relief. The director pinned two lamps at (1,5) and (9,5), required a pedestrian connection and painted a three-cell water barrier across columns 4 to 6. Only the seven stations between the lamps were open for paving. The [test](../../../../tests/integration/settlement/site-exploration.test.ts) supplies the corresponding input and walks to the far approach with real contacts. The camera in the second view faces along the span from the near approach. A successful ground-grid witness alone does not certify every capsule sweep.

The [native and optical readbacks](../../../../tests/integration/settlement/site-exploration.test.ts) walk the capsule through a doorway and across a real constructed bridge, probe adjacent open water, check wall occlusion, glass transmission and incomplete-survey refusal. Run `npm exec vitest run tests/integration/settlement/site-exploration.test.ts`.

[Regional contact handoff](frontier-contact.ts) cooks checked solid faces into unbound shapes
in a private Havok V2 scene. Bounded origin changes move static bodies, not signed-world
Float32 vertices. Each candidate needs a complete 5×5 signed block set plus the retained
survey if it overlaps. Certification excludes an outer station of unknown incident cover.
An independent signed-field readback requires actual indexed wet vertices, non-solid river
stations and supporting roads, probing the old hub, both halves of the cut and the new hub.
A 3 cm half-ray cannot reach 4.5 cm lower earth if the road disappears. A native failure
withdraws the candidate and rebinds the previous set before returning. Stamps expire on
handoff and shutdown. Exposed coverage describes a static contact query, not a guarantee
of arbitrary route reachability.

[Havok checks](../../../../tests/integration/settlement/site-frontier.test.ts) take a real
upright sweep from the old road onto the new arm and back in both axis orientations, reject
a flooded placement, deliberately reclassify the path as non-solid paint, then check denial,
rollback and body release. This contact scene does not teleport the player's local walker.
