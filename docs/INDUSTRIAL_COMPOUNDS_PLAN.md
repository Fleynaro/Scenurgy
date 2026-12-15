# Industrial compounds for regional worlds

This is a plan for fictional scenery. The two compound builders must not
model working industrial processes. Reuse existing native industrial building
recipes and fit independent, named child modules on surveyed land.

| Builder | Layout vocabulary | Useful independent dials |
| --- | --- | --- |
| Thermal power station | Generator hall, auxiliary sheds, stack yard, optional cooling towers, transfer galleries, service loop | Site scale/shape, main hall envelope, stack count/height/finish, cooling count/profile, wear, plume intensity, shell stock |
| Refinery | Process-block silhouettes, scenic columns and dense pipe racks, storage yard with round tanks and containment berms, warehouses and truck gate | Process rows, rack width and height, tower profile/count, tank capacity as geometric scale, storage share, layout/spacing, cladding and weathering |

Shared modules describe geometry, transform, fit bounds, role, access and effect
anchors. A stack or cooling tower has its own optional, controllable outlet
emitter anchored to its rendered mouth. Dry translucent grey-white smoke/steam
drifts, enlarges and fades; it does not light the terrain. No heavy per-fixture
particle system: keep a bounded shared playback pool, visibility cutoff and stable
near/far variants. Show a closed or inactive tower with no plume.

Both programmes work in American and Russian modern contexts. The shared planner
can consider only a marked industrial district or a surveyed outskirts lease,
with real access and enough contiguous dry ground. Auto-placement must pass a
settlement-size and industrial-use threshold and a seeded eligibility choice;
leave compatible sites unused sometimes. Keep a refinery well away from ordinary
residential plots rather than forcing it beside a city or using the site size to
choose an era. Tier and locale tune the stock after admission. A small settlement
does not gain a refinery from a random draw.

## Verification

- Confirm top-down boundaries, no overlapping child footprints and a continuous
  service entrance. Both compound families need small, normal and large presets.
- Compare positive authored and eligible random cases to negative village, unfit,
  wet and unsuitable era cases. Compare both regions on the same source plan.
- Show actual renderer frames at ground level and overhead. Confirm separately
  that outlet positions remain exact and that inactive/distant emitters do not
  allocate unexpected meshes or simulations.
