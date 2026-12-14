# Spacecraft · Flight stock

[Shared kits](../README.md) · [Spacecraft](../../README.md#flight-damage)

## Scope and entry points

Open a spacecraft in **Models → Flight mode → Enable damage**. This option is
off for all presets, including saved settings predating the control. Flight
uses a private build; returning to inspection restores the original model.
The [Gallery registrations](../../../gallery.ts) select an explicit airframe
for each of these standalone cards:

| Kit                 | Inspected cards                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| Capital and station | Arclight, Invisible Hand, Munificent, Imperial Star Destroyer, Acclamator, Lucrehulk, Death Star |
| Transport           | Millennium Falcon, LAAT/i, Lambda, Slave I, Naboo Royal Starship                                 |
| Starfighter         | Eta-2, Delta-7, ARC-170, TIE Fighter, Interceptor, Bomber, X-wing, Y-wing, Vulture, Naboo N-1    |

The [Venator](../../ships/venator/README.md) already supplies its own native
recipe. Neither signed construction providers nor historical World saves
acquire these inspection-only records. A ship placed inside another model
does not acquire a second damage session from its standalone card.

## Authoring and validation

1. [Card adapter](card.ts): install the shared SDK switch once. Projection
   code loads only on request. Keep the source draw prefix, materials, vertex
   buffers and indices intact; **Flight** reuses that prefix on the GPU.
2. [Frame declarations](frames.ts): list actual builder part IDs for
   roots, paired stock, load-bearing members and drive cases. Separate the
   Lucrehulk ring from its removable core. Do not rely on an ID prefix:
   Eta-2 foils use `port`/`starboard`, its drives use `left`/`right`.
   Optional parts are included only if drawn. Check the outer rails as
   well as the central spar at coarse detail.
3. [Stock projection](stock.ts): map the original surface ranges to
   physical profiles. When the same part is reused for several finishes,
   only its non-metal hit ranges acquire a transient suffix, for example
   `portWing#pane` on the LAAT/i. A brittle window cannot become a support
   for its own frame. Lens shards retain the source opacity; padding uses
   polymer and exposed structural stock uses metal. Neither colour nor
   apparent brightness determines the material.
4. Thickness is authored in thousandths of the rendered span. Measure
   indexed vertices, not a shared allocation or a nominal ship length.
   The active runtime computes contact and releases disconnected groups;
   this kit does not create a hidden interior, pre-fractured cells or a
   second collision mesh. This is a visual approximation, not a strength
   or navigation simulation.

## Regression scope

From the repository root:

```sh
npx vitest run --maxWorkers=1 --minWorkers=1 tests/unit/gallery-fracture-card.test.ts tests/integration/assets/spacecraft-fracture.test.ts
```

The [fleet tests](../../../../../tests/integration/assets/spacecraft-fracture.test.ts)
check all three LODs and old settings, then sample actual separation and
clearance on the TIE Fighter, transparency on its front window, mixed
materials on the LAAT/i, a two-sided section on the Invisible Hand, and
independent Core Ship / ring builds. The tests cover local geometry, not
pixel parity. The [existing HD inspections](../../README.md#native-gallery-review)
show intact models; they are not evidence of fragmentation. Browser review
must use the same installed provider, inspect before / contact / separated
frames and compare **Reset damage** with the original pose. Do not claim a
mobile frame-time budget from a desktop software render.

[Flight regression](../../../../../tests/browser/gallery-fleet-destruction.spec.ts)
opens the installed TIE Fighter in the Models workbench. The test observes
native Worker dispatches without changing their payloads, clicks a visible
spar, then waits for **all** transient chips to expire. Inspect the attached
`intact.png`, `contact.png` and `separated.png`: the detached wing must
still be present and the main body must drift independently. Reset must
close the lease, clear the motion and reproduce the exact `intact.png`
digest. After building the reference application, run
`npx playwright test tests/browser/gallery-fleet-destruction.spec.ts --project=chromium-reference`.
