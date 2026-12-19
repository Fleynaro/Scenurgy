# Permanent circus

[Buildings](../README.md) | [Provider rules](../AGENTS.md) | [Vector resolver](../../generation/resolver/venues.ts)

[buildCircus](index.ts) owns the permanent oval venue, with its street portal at +Z, centre at the origin and Y up in metres. [Gallery](gallery.ts) and explicit modern circus pins use [decodeCircus](parameters.ts). A fresh worker-local draft goes to the [compound projector](../industrial/compound.ts), which shares procedural palette, fracture, grouping and optional contact bindings. No persistent scene state or light baking.

| Control | Allowed values and default |
| --- | --- |
| interior | Boolean, false. When true, fixed open entrance and accessible audience and backstage areas at all three LODs. Omitted and false retain the exterior recipe. |
| width, depth | Diameters 18 to 62 and 16 to 60 m, defaults 30 and 27 |
| eaves, rise | Drum height 4 to 18 m and dome rise 0.5 to 18 m, defaults 7 and 5 |
| doors | Clear chord before jambs 2 to 8 m, at most 36% of width, default 4.8 |
| dome, lantern | Curvature blend 0 to 1 and crown radius fraction 0.08 to 0.42, defaults 0.64 and 0.24 |
| wallColour, roofColour, accentColour | RGB integers 0 to 0xffffff, defaults 0xc4b5a5, 0x536874 and 0x934f40 |
| seed, weathering | Finish variation 0 to 65535 and wear 0 to 1, defaults 71 and 0.21 |

Invalid pins, unknown controls and wide portals fail admission. [Layout](layout.ts) defines the elliptical chords. [Arena](interior.ts) starts both wall and scan-converted apron at the same half-angle asin(doors / width). The raised 240 mm entry leads through a break in the wooden curb. The short axis bounds the ring and up to nine 172 mm risers per bank. Each central step spans the walking axis to avoid a crack between adjacent chords. Rear dressing rooms have independent doors and a shared breakable wall. Ceiling lining sits 85 mm below the roof. The 36 occupied wall chords and step stations survive all tiers. Distance reduces roof bands and small joinery. The sand finish, fixtures and thin soffits are visual detail. The audience terraces are empty, without seats, occupants or moving doors.

Run `npx vitest run tests/integration/assets/circus-layout.test.ts tests/integration/vector/shared-venues.test.ts tests/integration/vector/building-walk.test.ts` for dimension extremes, fracture, steps, initial obstruction and a walk through the cut. For HD views start `npm run dev -- --port 5186 --strictPort` and run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs buildings circus 0`, then repeat with 2. Reviewed evidence, independent of GPU residency and mobile timing:

| Preset | Near / Mid / Far triangles | Source bytes | Draws |
| --- | --- | --- | --- |
| [Neighbourhood ring](ring.png) | 14408 / 11816 / 10376 | 817248 / 666912 / 585696 | 15 / 15 / 14 |
| [Compact bank](bank.png) | 12112 / 10000 / 8560 | 688848 / 564432 / 483216 | 15 / 15 / 14 |
