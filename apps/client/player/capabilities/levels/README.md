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
