# Courtyard garages · Гаражи

[Russia](../README.md) → Models → Utility buildings → Garages

An editable building system, not a row texture. A single private outbuilding
uses exactly the same module as a cooperative. Each garage has real rear and
side walls, a floor and roof, an empty interior, and paired steel leaves. A
zero gap makes a continuous slab and **one** party wall at each joint.
Placement, driveways, vehicles, ground and snow are not baked into the asset.

## Construction and placement

- [Controls and cold plan](parameters.ts): `decodeGarage(pins)` validates sparse
  controls. `garagePins({seed,cost,bays})` accepts a stable uint32 key, 0–1
  affluence and an optional count (one by default). Higher cost increases the
  chance of masonry and reduces corrosion; it does not decide the location.
  Apply further authored pins **before** reserving the site.
- `garagePlan(p)` is the common drawing: origin on grade at the middle of
  the structural envelope, east +X, up +Y, doors +Z. It returns a conservative
  closed box including trim and optional flue allowance. The body width is
  `bays × width − seam`. Each entry has a centre X/Z, clear width and a
  separate 5.5 m pullout ahead. Rotate these with the object. Reserve the
  pullout too; the closed box alone does not measure an open gate or prove
  drive access. Passable width cannot exceed module stock minus two walls
  and 16 cm for posts. Height is capped below the 12 cm minimum lintel.
- [Survey](survey.ts) places [roofs](roof.ts) and [gate assemblies](gate.ts).
  [Finishes](finishes.ts) uses the common Eco, Standard, HD and Ultra HD
  material path, without photographs, scene lighting or weather maps.
- [Models](gallery.ts) gives each bay its own **Open garage** control. Hinge
  lines turn opposite ways; paint, patch, number, hardware and relief travel
  with the correct leaf. The inset wicket is a *panel detail*, not a third
  articulated leaf. No smoke, lighting, vehicles or fictitious panes.
  Destructible uses the opt-in flight sandbox: only grade pads are fixed,
  brick/plaster and steel keep different cut stock. Empty storage volumes
  are intentional, not sealed apartment cores.
- [Signed provider](index.ts) shares the three LOD schedules, vocabulary,
  static wall contacts and the selected access mode. The closed recipe
  keeps the original leaf contacts. Animated obstacle collision and persistent damage are not part of
  this provider. [Urban leaves](../urban/README.md) keep the vehicle gallery
  off the planning path.

## Walkable bays

The `interior` toggle defaults to false. Enable it for raised concrete
kerbs and rear bumpers, enamel protection strips, steel studs and an open
entry at every address. The original slab remains the floor. Mid reduces
stud count and Far drops the strips and studs. The [door solver](gate.ts)
sets the initial opening to the authored travel or the angle needed for
1.10 m between nominal leaf tips, whichever is larger. The workshop plan
fits the lintel with at least 1.90 m of headroom and increases the centred
reservation to cover the leaf swing. The static SDK omits parked leaves
and declares the measured frame opening. Models preserves individual
hinges. City indexes each oriented leaf and wall, including the single
divider of a shared pair. Vehicle clearance needs separate evidence.

![Steel bay](bay.png)
![Brick lining](brick.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia garages 0`
with Vite on port 5186 and repeat for index 1. Both sets of HD views were
inspected. Preset 0 generated 4,506 / 2,796 / 1,104 triangles with
388,476 / 241,416 / 95,904 bytes of geometry at Near / Mid / Far.
Run `npx vitest run tests/integration/assets/russia-garages.test.ts tests/integration/vector/regional-garages.test.ts tests/integration/vector/building-walk.test.ts`
for bounds, SDK entries and the [shared wall breach](../../../tests/integration/vector/building-walk.test.ts).

## Controls

Lengths are metres in 1 cm steps; fractions use steps of 0.01. Counts are
integers. Defaults below are those of a sparse request, not a selected card.

| Control | Domain · default | Effect |
| --- | --- | --- |
| bays | 1–12 · 5 | Number of independent modules |
| width / depth / height | 2.9–5.2 · 3.4 / 4.4–9 · 6 / 2.15–3.6 · 2.42 | Pitch, body depth, grade to eaves |
| slab / seam / gauge | .04–.18 · .07 / 0–.45 · .1 / .04–.25 · .06 | Grade pad, gap (deducted from pitch), wall thickness |
| shell | steel (default), brick, concrete, plaster | Wall substance and fracture response |
| sidePitch | .12–.6 · .24 | Vertical steel wall corrugations at Near |
| roof | gable (default), shed, flat | Per-bay ridge, rear fall or level cover |
| rise / drift / verge | .12–.94 · .5 / 0–1 · .41 / .04–.35 · .17 | Nominal rise, possible seed reduction and front/rear margin; flat ignores rise |
| flues / vents | 0–1 · .21 / .55 | Independent flue and lintel grille frequencies |
| clearWidth / clearHeight | 2.1–4.4 · 2.96 / 1.9–3.1 · 2.21 | Requested opening, fitted to stock |
| gate / ribPitch | pressed (default), plate, corrugated / .11–.47 · .18 | Gate relief and fold spacing |
| wickets / number / pull | 0–1 · .35 / 0–988 · 13 / .55–1 · .98 | Inset panel frequency, first serial (0 hides), fraction of 90° travel |
| rust / grime / fading | 0–1 · .46 / .31 / .24 | Metal oxidation, dirt, paint bleaching |
| scatter / repairs | 0–1 · .67 / .24 | Replacement enamel frequency / chance of welded patches on smooth plates |
| wallColour / roofColour / gateColour | sRGB8 · #76655F / #554D47 / #813A30 | Walls, covering, gate enamel |
| repairColour / accentColour / trimColour | sRGB8 · #89969B / #523732 / #403A36 | Two alternative enamels and steel angles |
| seed / lod / destructible | 1–99999 / near, mid, far / false or true | Viewer only; initial values per preset, Near and false |

Far keeps the footprint, openings, full gate motion, gables and drawn flues.
Mid restores jambs, pulls, pressed relief, plaques and vents. Near resolves
stencil digits; Standard adds gate and wall detailing, tapered oxidation and
hardware; High and Ultra add seams and denser relief. Work and geometry are
bounded per bay. The asset batch count follows finishes rather than parts;
interactive inspection additionally separates independently moving draws.

## Verification

[Targeted suite](../../../tests/integration/assets/russia-garages.test.ts):
all seven editable examples (courtyard 8307, silicate brick 831, blue enamel
101, painted block 8133, outbuilding 621, service row 9821, patina 43)
at all three distances; 64 placement seeds; off-preset checks for a shared
12-bay block, extreme widths, cancellation, typed stock, geometry budgets,
independent leaves, section response and SDK sealing.
