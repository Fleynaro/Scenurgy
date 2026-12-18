# Sadovoe: north bank of the public crossing approach

The existing Suvorova crossing, surface, axes, and east trade forecourt are
not part of this package. This is the **other** crossing, west of the market.
The 2025 archive views at E397.72/N−382.78 and E428.02/N−385.34 show the
north sidewalk asphalt and a low gray diamond fence, plus an open earth/gravel
path toward the existing trade yard and a short northward leg. The 2023
station confirms the junction but was not used for temporary objects.

No source axis is shifted. The west footway is 36.256587 m (13683564);
earthen ties follow 18928614, 1264862, 18385724 and 1385545. They do not
make the north curb into an accessible ramp, paint a crossing, or continue
into the hidden private approaches. Rail offset, height and bays are a
conservative image fit, not a second archive survey. The rail ends before the
crossing and runs for only the ~22 m seen from the west. The shared tall tree silhouette at the corner is a parallax-fitted crown
and anchored trunk, not an inventory of hidden trees. No photos, sign
repetition, cars, or terrain relocation are included.

West-bank material caps are thin appearance corrections to existing deck
geometry; the road plane is not touched. Near/Mid keep metal diamonds, Far
keeps only posts and top line. Use `drawEastRingCrossingWithWestBank` instead of `drawEastRingCrossing`
in both detail entry points. The inner crossing and source mode stay intact.

`python -B .../sadovoe-retail-west-bank/compile.py --check`;
`npx.cmd vitest run tests/unit/real-cities-sadovoe-retail-west-bank.test.ts`
