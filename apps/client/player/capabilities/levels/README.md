# Explore a modular level

[Player capabilities](../README.md) · [Level grammar](../../../../../asset-packs/levels/README.md) · [World checks](../../../../../asset-packs/levels/world/README.md) · [Portable inputs](../../examples/README.md)

Open **World → Ready-made examples → Meridian observatory → Generate world**. Use **Next viewpoint** to inspect each transition and hall. Look with the mouse and fly with WASD or arrows. **Save checkpoint**, close the page and use **Continue** from the home screen. This restores the assembly on a new timeline, not a bookmark to the last camera angle.

![Production captures: upper pair, observatory and its adapter. Lower pair, restored custom hall and an inclined bend.](interiors.jpg)

The upper row uses the unedited Meridian draft. The lower row is a new **five-room, two-deck** request after a cold Continue. It fixes two rooms and a rising 49.75° arch-to-round transition with four wall pipes per side and three lamps per bay. The other rooms and their connections are inferred. These are captures of the live World canvas, not Models, supplied reference art or a render substituted on load.

## Design another arrangement

In **World type → Levels**, replace **Level layout · JSON**. Start with `{"count":[5,8],"decks":2}`, or try this more precise request with **World seed** `829013`:

```json
{
  "count": 5,
  "decks": 2,
  "rooms": [
    { "id": "a", "shape": "round", "width": 13.1 },
    { "id": "b", "shape": "box", "width": 15.6 }
  ],
  "links": [
    {
      "id": "ascend",
      "from": "a",
      "to": "b",
      "bearing": 3.3,
      "turn": 49.75,
      "run": 14.78,
      "rise": 5,
      "stairs": true,
      "width": 4.75,
      "profile": "arch",
      "endProfile": "round",
      "finish": { "pipes": 4, "lamps": 3, "overgrowth": 0.88 }
    }
  ],
  "finish": { "wall": 4610167, "pipes": 0, "windows": 0.53, "lamps": 3, "light": 16756821 }
}
```

Omit the optional layout `seed` to vary the result with the World seed. Local finish overrides are sparse: this flight has wall pipes even though the rest of the level has none. Specify `"door": "iris", "open": false` on a link for a closed iris and two control pads. The state is static. Survey flight passes through geometry; the checked contact stream is not a grounded actor, door interaction or animation.

The [registration](../levels.player.ts) supplies the [editable form](form.ts) and Director grammar. [Admission and readback](receive.ts) request a bounded [worker projection](projection.ts); the [session](session.ts) derives camera frames only after a verified read. The [renderer](view.ts) uses emitted PBR materials and bounded inspection lights. Models remains the place to edit and regenerate individual modules and inspect cutaways.

Reproduce the [World](../../../../../tests/browser/levels-world.spec.ts) and [Models](../../../../../tests/browser/levels-gallery.spec.ts) checks after `npx vite build` with `SCENURGY_NO_GAMEPADS=1 npx playwright test --project=chromium-production tests/browser/levels-world.spec.ts tests/browser/levels-gallery.spec.ts`. The World test compares catalog-backed recipe, witness, contacts and identity, checks provenance across a fresh page and records actual canvas frames. Browser rendering is not a mobile gate.

## Runtime bulkheads

Choose **World type → Levels with interactions** and use a layout with a
`split`, `shutter`, or `swing` doorway. A reusable gate exposes controls
under its link's own occurrence path. Open, close, set a fractional target
or stop a stroke without regenerating the layout. **Walk on ground** checks
the real structural triangle contacts plus the selected moving leaf's
authored Havok boxes; the mesh and boxes sample the same fixed ticks. Loading
the original **Levels** edition still uses its signed, static geometry.
Larger control lists are searchable by occurrence path or control name, and
show at most eight controls at once. Long named-stop lists use a destination
picker. Page changes do not reset or retarget a moving occurrence.

**Save checkpoint** captures the current simulation tick along with the
World history. **Continue** reconstructs the moving pose at that tick and
plays the rest of the stroke without issuing a command. In this edition,
new interactions can be saved on the continuation as a verified child
suffix of the archive, leaving the original prefix immutable. A bookmark
cannot substitute another recipe, revision, parent history or new provider
authority. Up to 32 saved continuation links are accepted in a lineage;
this is not an unlimited branch archive.

Walking is refused when the exact static contact set or moving proxies
cannot be installed within the native budgets. Iris leaves still lack an
admitted solid proxy; mixed arrangements containing them are inspection
only. A local walking actor inside a supported gate's conservative swept
volume blocks new travel before the host accepts the command. Switching to
**Inspect level** changes the camera, not the reserved physical position.
Return to walking and step outside the aperture to release the gate. A saved
viewpoint must clear the current lease and the remaining travel of active
mechanisms before it can be restored. Walking input
waits out an in-flight stroke rather than racing a closing panel.
This does not yet implement multi-actor scheduling or automatic reversal,
dynamic route planning, general object recognition, or stair rehearsal for Levels.
**Check capsule clearance** probes the selected passage from one side of
its aperture to the other, using the same native domain and profile as the
walking Player. It reports a tick-scoped result, not route authority, floor
support, or clearance after later commands.

### On-demand aperture visibility (interactive edition)

In **Levels with interactions**, aim the current inspection or walking camera
toward a near bulkhead. Choose its child occurrence in **Aperture visibility**
and press **Probe visibility**. In inspection mode, **Look at aperture** turns
the existing camera without moving its eye. The result is a snapshot at the acknowledged
simulation tick, tracing a short eye-to-aperture segment through the checked
indexed surfaces. Probe again after an interaction to sample the new position
of the leaf. The result is about this optical path, not object recognition.

The reference backend admits at most a 16-member, 50k-triangle complete
interactive Level and a 14 m probe lying in the observer's forward view.
No complete witness, unsupported glass/non-rigid optical surface, off-view or
out-of-range demand yields **Unknown**. Physics contact is not treated as
optical geometry. Nothing updates the optical index on each render frame.
