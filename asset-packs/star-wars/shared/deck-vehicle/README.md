# Static deck vehicle contract

[Star Wars pack](../../README.md) · [Vulture Droid](../../spacecraft/ships/vulture-droid/README.md) · [MTT](../../vehicles/ground/mtt/README.md)

This is private reusable presentation code, **not** another vehicle or World service.
The [public tests](../../../../tests/unit/invisible-hand-vehicles.test.ts) use package
subpaths. Each vehicle exports a Gallery card, a standalone async build function,
a placement function, numeric controls and data-only vocabulary. There is no
versioned worker operation or claim of independently saved World stock.

## Placement

Use the origin of the external support plane as the attachment datum. Metres,
+Y up, nose toward +Z. A positive yaw about +Y moves the nose toward +X. For a
point in the local drawing, first apply the requested shape ratios (MTT only),
then the display scale, yaw and translation. Normals take the inverse transpose
of the ratios and are renormalized. All three output streams (including the
static contact triangles) are already in the destination frame: do not apply
the transform twice. `extent` is the scaled, pre-yaw [width, height, length].
`construction.bounds` instead encloses the eight transformed box corners plus
0.5 mm Float32 allowance. Reject non-finite or off-deck coordinates outside
the open local interval (−4096,4096) m; use a local origin for large scenes.

The required `star-wars:hand.deckMount` v1 port `${id}.mount` records the
transformed centre, 1 mm tolerance and quaternion. It locates a static
occurrence, **not** a traversable opening. Match a receiving deck frame and
check the entire pad footprint against a flat bearing surface, available
headroom and neighbouring envelopes. A placement function is not a packing
solver. [Stand geometry](stand.ts) gives each shoe the same floor face in
the render and contact streams. Raising the body adds posts, not a hovering
gap. Width and length multipliers scale footprints before the overall scale.
The feet are visual and contact geometry, not rated structural supports.

## Output and limits

- [Controls](controls.ts) share strict range, step and unknown-key checks
  between direct calls and the browser. Presets contain only field assignments.
  `lod` in the UI selects the requested level. The explicit level argument
  takes precedence on a direct call.
- [Skin](skin.ts) writes a deterministic two-pass surface stream with the
  pack's indexed facet writer. The first pass records ownership and the
  independent proxy once. The second fills exact buffers for one LOD, not
  three complete meshes. Each batch is one coating; individual occurrences
  retain dotted part and slot addresses, not separate draw calls.
- [Vocabulary](identity.ts) keeps appearance, substrate and semantic role
  separate. All current skins are opaque, including reflective inset glass.
  PBR responses and numeric tint fields control each finish. No imported
  geometry or third-party textures are required.
- [Fabrication](fabricate.ts) returns `meshes`, `construction`, `contact`,
  `port`, `extent` and measured `facts`. Contact is unindexed Float32 XYZ,
  three points per triangle. Its SHA-256 is the collider identity. It stays
  invariant under a pure LOD switch. Proxy volumes deliberately approximate
  curved surfaces: use visible triangle ranges for optical queries.
- Per occurrence guard: 36,000 visual triangles, 2,600,000 typed geometry
  bytes and 4,096 tracked part, slot and mount records. The geometry cap
  does not include the separate proxy or JavaScript object overhead.
  Nominal visual deviations are art-direction estimates, not certified
  Hausdorff bounds. No dynamics, fracture, navigation, or mobile GPU
  benchmark is implied. See individual measurements and captures above.
