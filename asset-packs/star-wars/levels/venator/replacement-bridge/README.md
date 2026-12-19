# Surveyed Command Bridge

**Models → Star Wars → Levels → Venator: Surveyed Command Bridge**
Direct route: `models.html?model=star-wars%2Fvenator-replacement-bridge`. This is a standalone interior for reviewing the new geometry; opening this card does not spawn the external Venator. The older bridge card remains available separately.

![From the forward walkway: raised deck reflects the physical white lights under the glazing; operator bays below and a star field beyond](review-forward.jpg)

![From the holotable compartment: the ceiling lights and illuminated rear grille appear both directly and reflected across the deck](review-aft.jpg)

![Open-roof overview of the stepped deck and the three compartments](review-section.jpg)

## Reference and scope

Reconstructed by hand in TypeScript after surveying **[Star Destroyer Bridge (Star Wars), KLGaming](https://sketchfab.com/3d-models/star-destroyer-bridge-star-wars-40656d2870fa43cba1b53785363611f7)** ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The source is titled _Star Destroyer Bridge_, not a canonical Venator interior; the project owner chose it as the shape reference. Changes: modular reauthoring, reduced faceting where it does not change the main silhouette, simplified furnishings, material replacement, new Levels semantics, three LODs and optional section inspection. No reference vertex/index buffer, embedded photograph, texture atlas or GLB is loaded or shipped. The screenshots above are native renders of the new builders.

The source contains **229,052 triangles**, 62 meshes and 12 source images. Signed X runs across the room, Y is up, and the forward glazing looks towards −Z. All builders use the same metre frame: centre walkway at y=0, crew pits at −1.68 m, front glazing around z=−4.75, dividing aperture at z=6.30, holotable centred at z=9.90, rear opening at z=13.44 and overall aft end at z=18.91. Source sliding leaves extend invisibly up to +3.66 m above the ceiling; the reconstruction omits those concealed tips. The visible projector reaches +3.089 m. Review compares exposed geometry, not the bounding box of hidden surplus.

| Builder                           | Fabricated components                                                                                                                                                                        |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Shell](shell.ts)                 | Angled bow glazing, mullions, sill facets, curved vent/lamp fascia, paired wing projections, dividing bulkhead and aft walls                                                                 |
| [Decks](decks.ts)                 | Continuous pressure deck and deliberate pit voids, centre walkway, panel seams, ceiling cassettes, axial ducts, practical light banks                                                        |
| [Consoles](consoles.ts)           | Front perimeter stations, repeated screens/key banks, pit CRTs, equipment bays and angular aft operator banks                                                                                |
| [Fittings](fittings.ts)           | Twelve drafted seats, holotable pedestal, suspended projector crown, parked leaves, paired diagonal closures, distinct switch pads                                                           |
| [Surface treatment](materials.ts) | Almost-black polished enamel on the main deck; satin dark-grey steel casings, brushed metal edges and separate lit legends. Pigment uses seeded metre-mapped stock, not baked room lighting. |

Near/Mid/Far use different authored geometry. The coarse room keeps physical openings, pit floors and furniture silhouettes. Meshes batch compatible finishes, but every generated part keeps its own semantic surface ranges. The intact room has no passage mount in this standalone card. A section removes only the overhead optical ranges: solids are unmodified. Doors/chairs/table are evidence of shape, not claims of functional controls.

## Inspection controls

- **Mesh LOD / Detail level:** Near (0), Mid (1), Far (2). Build one representation at a time.
- **Presets:** Command watch (intact), Open-roof survey, Cool night watch. With Live update off, click **Regenerate** after changing the preset.
- **Camera locations:** Forward glazing, Aft holotable and Operator pit are available on generated rooms. **Open-roof overview** appears only after generating the cutaway.
- **Surface:** `roughness` controls the three finish families without polishing the walls like the floor. `wear`, `grainPitch` and `seed` adjust the procedural stock; `polish` controls coating and `deckReflection` (0–1) requests a live reflection on the actual upper floor. Zero or Far LOD uses ordinary PBR; pit floors and cabinet faces are not receiver planes. The standalone Models viewer uses a bounded view-dependent render of the real room: Standard uses a 256-pixel target and HD uses 512 when supported. Eco, wireframe, an underside view or hardware without support falls back to ordinary PBR; the moving ship does not use this static room-only mirror. `glow` controls only the emissive strength.
- **Palette:** Independent shell, deck, rib, panel, trim, lamp, display, signal and glazing pigments. Glazing opacity is independent of the exterior star context; stars disappear when the context is disabled, not because photons are painted on the window.

## Validation

[Integration checks](../../../../../tests/integration/assets/venator-replacement-bridge.test.ts) traverse actual buffers and all LODs. They test finite nondegenerate triangles, true contacted floors and clear central aisle, correct opt-in camera ownership, separation of the upper-floor reflection receiver, independent pigment seeds, invalid settings and unobscured front-console caps. [The browser test](../../../../../tests/browser/venator-replacement-bridge.spec.ts) opens the production Models route, moves through the actual authored eyes, then explicitly builds the cutaway. These sampled probes do not assert universal collision freedom or a usable externally connected ship.

On Windows, a same-camera **0.52 / 0 / 0.52** comparison in Standard showed the grille and light banks disappear and return on the deck; mean RGB differences in the sampled front and aft floor regions were 22.8 and 24.8 levels out of 255. A ceiling control stayed unchanged. The two interior images above were captured in HD.
