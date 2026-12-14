# Lighting

[Construction, budgets and inspection](../technical/README.md)

- [Desk lamp](desk-lamp/README.md): Jointed task lamp with two separate arms, articulated hinge hardware, angled shade and broad circular foot.
- [Lantern](lantern/README.md): Indoor carry lantern with enclosed glazing, separate burner, cast frame, vented roof and bail.
- [Light bulb](light-bulb/README.md): Exposed incandescent-style bulb with wound base, glass envelope, lead supports and configurable filaments.
- [Oil lamp](oil-lamp/README.md): Oil reservoir with a fitted burner, vented gallery, wick, chimney, flame and optional loop.
- [Pendant light](pendant-light/README.md): Ceiling rose with a suspended hub, radial arms and independently sized pendant shades.
- [Wall sconce](wall-sconce/README.md): Decorative wall fixture with backplate, articulated radial branches, etched diffusers and metal bezels.

## Models → Interact

The desk lamp, sconce and pendant declare the exact optical centres and
diffuser owners in their recipes. One- and two-head designs have individual
power switches. Larger arrays use two contiguous banks; each bank switches
all of its diffusers and one practical light at a real head, never a
fictional source between bulbs. A zero-brightness build supplies no static
light; the retained preview reserves its rated light in the off state.
The lantern drives its actual burner core. An extinguished oil flame disappears
entirely, leaving the wick and glass in place; a cold light bulb instead keeps
all one to seven filaments visible and switches them as a single circuit.
The [focused checks](../../../tests/unit/gallery-practical-power.test.ts)
exercise the ownership, light budget and off/on behavior at all three LODs.

## What an installed World can verify

Standard can build native ceiling diffusers as part of a [Levels room](../../levels/site/project.ts).
The exact optional [fitted home](../../../apps/client/composition/site/fitted-home.edition.ts)
can do the same through separate Buildings and Levels constructors. The light-channel faces
live under the room owner's existing recipe. Both detail tiers keep the attributed diffuser
surfaces; the near optical reader can hit them. Their opaque appearance does not carry a
physical source, and an illuminated-looking button or material is not an emitter either.

The [Site supplier lookup](../../settlement/semantics/rules/site-service.rules.ts) currently
resolves `site:provide.light` as a separate stock role. The audited Standard pin has the legacy
lamp and the native Streetscape streetlight; neither measured body fits the Gallery's existing
2.26 m interior floor-body allowance in the tested profiles. The desk lamp above is an actual
native Gallery model, but that entry has no installed Site type or measured tabletop/power
grant. Explicitly requesting it does not substitute a streetlight. These are limits of the
tested catalog and placement contract, not an assertion that no other lamp could fit.

[Site rendering](../../../apps/client/rendering/site/index.ts) adjusts material self-light with
dusk. Even the real Babylon point lights in the [standalone Levels inspector](../../../apps/client/player/capabilities/levels/view.ts)
follow the inspection camera as a display fill, not the published fixture. The
[optical sensor](../../../apps/client/player/perception/README.md) measures visibility and
transmission, not illumination. A future physical lighting edition needs an independently
verified emitter tied to an exact owner, part, pose, active local source and bounded photometric
influence, followed by a separately fenced resident receiver. It cannot infer any of them from
a colour, a mount or a service label.

The [focused World regression](../../../tests/integration/assets/site-interior-light-boundary.test.ts)
generates and cold-reopens three distinct room/style/stock combinations, with real furniture
support, both native detail tiers and exact visible parts. It also checks atomic stock-limit
refusal and rejection of an unregistered task-lamp type. It is not a viewport or lux test.
