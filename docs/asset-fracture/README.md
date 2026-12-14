# Asset fracture in Models

[Design documentation](../README.md) · [Gallery fracture ADR](../adr/0004-gallery-local-fracture.md) · [Flight viewer](../../apps/client/gallery/range/README.md)

This branch extends the existing local Flight sandbox. In **Models**, choose a
supported card and open **Flight mode → Enable damage**. A card's optional
**Destructible** setting is off for ordinary inspection; the sandbox requests
the enabled projection when armed. **Reset damage** returns to intact
geometry. The session is transient. It does not alter a signed World recipe
or save destruction as a durable World event.

| Family | Verified behaviors |
| --- | --- |
| Generic Levels | Six cards use backed, local recesses for opaque floor, wall and ceiling surfaces. Repeated contact cannot advance through the backing. Glass remains separate; openings remain actual geometry. |
| Star Wars Levels | All 94 registered interior cards were ray-picked and edited; all 801 preset/LOD combinations were admitted, including the Near Theed Palace, Jedi Temple assembly and Invisible Hand. Whole-scene detail stays intact; only bounded overlapping anchored surface draws are editable at one time. Existing panes and authored walkways keep separate responses. |
| Buildings | Four families keep real foundations fixed; fragments use authored structural and finish ownership. Local test rays check held-out structure and detached stock. |
| Vehicles | Seven families use authored frame and material responses. The windshield case tests a real new view through to the far pane; glass fragments keep the source transparency. |
| Trees | Branching, evergreen and scatter projections keep a rooted stump. A severed trunk carries the complete crown, including foliage attached beyond a local join. |
| Star Wars spacecraft | The Venator pilot is retained. Another 21 spacecraft plus the exterior Death Star station register actual hull and glazing. A TIE wing detaches without moving its opposite; the Invisible Hand keel has a visible interior section and detached stock. |

**Near Theed Palace in the normal Models Flight UI:** the Worker retained
453,810 source triangles and returned only two replacement draws (2,185
wall faces and 53 backing faces); it did not re-transfer texture pixels.
WebGL2 buffer uploads recorded 170,250 bytes from contact through the frame,
including transient debris, compared to 40,455,904 bytes at initial load.
The model did not drift and reset returned the exact intact canvas. This is
one measured desktop software-rendered contact, not a mobile frame-rate claim.

### Actual renderer evidence

These frames are 1360×768 HD captures from Babylon WebGL2 using the
actual registered builder and retained damage session. They are close-up
viewer/geometry evidence, not by themselves proof of the worker or Flight
controls. The clean and reset frames matched byte for byte for these renderer fixtures.

![Timber exposed in a timber-clad house next to the undamaged glass pane](timber-house-section.jpg)

**Timber house:** Near geometry, timber cladding, no cutaway; the cut exposes
timber rather than the uniform façade pigment. The original doorway and
attached ground are still visible.

![Beveled chamber cut with a continuous masonry backing](closed-masonry-recess.jpg)

**Closed chamber recess:** Basic chamber stock, Far geometry with the bare
shell and HD materials. The cut creates a bevel, aggregate finish and an
opaque rear surface inside the room, not a route outside. The Level's
higher-detail builds may first expose applied panels or trim.

![TIE fighter with a detached starboard wing and its port wing still attached](tie-separated-wing.jpg)

**TIE example:** The hit separates the starboard wing's support rather than
hiding a preview copy of the whole ship. The port array remains attached.
The draw contains the independently moving wing and local fragments, with
no baked impact light in the surface maps.

![A windshield opening, a thin transparent edge and short stress lines in the remaining pane](windshield-fracture.jpg)

**Windshield:** Front glazing removed locally, with the retained pane
behind it and no thick opaque ring. The tapered marks are local visual
stress lines, not a dynamic crack-propagation simulation.

![Wood fibres and subdued growth rings on the cut of a rooted stump](timber-stump.jpg)

**Timber stump:** Branching tree in Near geometry. Its real root collar
stays anchored after a complete crown separates. The remaining exposed
core has wood rather than rock or metallic stock.

**Worker/player check:** In the actual Models app, open the first Houses
preset (Alpine lodge), enter Flight, select HD and enable damage. A centre
contact produced live fragments while the anchored body reported no drift.
This check is separate from the close-up renderer fixtures above.
The [TIE browser spec](../../tests/browser/gallery-fleet-destruction.spec.ts)
also drives the actual Models worker and verifies the released wing outlives
temporary chips, with the full HD frame restored after reset.

### Bounded connectivity work

A join only needs triangles earlier in the current traversal. The bounds tree
can now discard subtrees whose lowest ID is not in that prefix, without
changing candidate order or the narrow test. An alternating Node benchmark
after one warm-up compared the exact before/after component labels on the same
Near structural stock. Across four samples per version, the median CPU time
for **connectivity alone** was 919 → 614 ms on the Invisible Hand (39,646
facets) and 1,397 → 1,047 ms on the Millennium Falcon (38,490 facets). Both
label arrays matched byte for byte. These are local CPU observations, not
complete impact latency, frame times or mobile results.

## Regression commands

Run focused tests from the repository root:

```sh
npx vitest run tests/integration/assets/structure-fracture.test.ts tests/integration/assets/vehicle-fracture.test.ts tests/integration/assets/spacecraft-fracture.test.ts tests/integration/assets/level-interior-fracture.test.ts tests/integration/nature/tree-fracture.test.ts
npx vitest run tests/unit/gallery-damage.test.ts tests/unit/gallery-islands.test.ts tests/unit/gallery-recoil.test.ts tests/unit/gallery-microstructure.test.ts
npx vitest run tests/integration/player/levels.test.ts
```

The measured checks distinguish provider/LOD admission, edit responses,
actual joins and scoped browser proof; they don't establish every projectile
placement, fast mobile rendering, structural engineering behavior, persistent
World damage, or a dynamic stress simulation. Optional sections use one extra
draw with bind-space material coordinates; their material tags do not change
the navigation, attachments or reach of the cut.
