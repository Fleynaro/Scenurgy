# Covered bumper-car arena
    
Native public-space/park fixture. Gallery name **Covered bumper-car arena**;
provider `public-space:make.bumper-cars`, model slot `bumper-cars`.
It is not a vehicle simulator, track ride or proposed real-world installation.
The car shells are staged in two rows with visible rubber contact bands,
cut-out seats, steering, lenses, underbody casters, and optional decorative
pickup stalks. They do not start moving when the Models camera opens.
    
## Geometry and placement
    
Coordinates are metres. Y is up, origin centres the reserve in X/Z, and +Z
faces the public walk. Width/depth are outside dimensions, not crop inputs.
The supports touch y=0; the finished 2.65–3.20 m outside mouth is at y=0.05,
`datum.entry = [0, 0.05, depth/2]`. Its actual slab uses the same points,
retains both lip corners at all LODs, and slopes up to the 0.17 m circuit
deck. Nothing north of that lip is included. Do not translate the whole
arena up to meet a paving mesh. `datum.circuit` marks the deck, not the
approach. The ticket booth sits to the side; jambs and stair-free loading
apron are separate semantic parts. The approach rails seat on independent
steel posts and footplates outside the aperture; its colored sill follows
the same slab grade. Eaves overlap their columns, ribs follow the canvas
stations at every LOD, and every visible timber windbreak board seats in
the shared posts via steel saddles at both ends.
    
The serviceable visual reference is the open pavilion, full perimeter
rubber band and low untracked deck of [Bertazzon's pavilion imagery](https://www.bertazzon.com/bumper-cars-pavilion-platform.php)
and the two-seat silhouette in [Bertazzon's New York gallery](https://www.bertazzon.com/bumper-cars-adult-new-york.php).
No manufacturer dimensions, wiring, technical instructions, mesh, texture,
font or photograph were imported. Rounded parallel slot profiles, an open
lofted cockpit shell, shallow segmented curbs, wide exposed cloth roof,
steel frames, real vector letters and separate diffuse warm bulb surfaces
are built procedurally. Per-material triplanar faces and editable finish
stock create texture response; no illumination or shadows are baked.
    
## Parameters and coverage
    
Width 14–18 m; depth 10.6–13 m; free entry width, turn corner radius, portal
eave/rise and fabric bays are independent. Fleet count 3–10, bounded shell
scale/station seed, canvas and 3 car swatches, roof valance, trim, rubber,
wear/gloss, timber slats, pickup silhouettes, Russian/English sign, lamp
presence/intensity are independently editable. Three presets only supply
these same fields. Lane loading stays free even with all ten cars. Car
swatches rotate by seed without changing the fleet poses. All four
casters under each parked chassis are aligned to the actual deck geometry.
    
Each body/seat/control, optical lens, deck, apron, canopy fabric bay,
occupied marquee letter, beam and perimeter band binds to an indexed
semantic range. Curved strips share fixed registrations at all distances;
Near makes more bend and car contour samples, Mid drops trim, Far retains
the hollow bodies, loading apron, control booth, support posts and outline
with fewer radial and rib stations. A cast frame envelope is conservative;
it is not a vehicle motion or engineering collision model. Further size
variation must preserve the floor/entry proofs and 7,500 Far triangle cap.
The Models detail mode can request the workshop's existing high/ultra
tessellations without altering the plan or transfer budget.
    
Run `vitest run tests/integration/assets/public-space-bumper-cars.test.ts tests/integration/assets/public-space-rides.test.ts`.
The first suite checks three real native levels, low/high non-preset
controls, mouth/cap, semantic ranges, static car separation, structural
contact and inspection budget. The rides suite checks the new catalog is additive and the old
1.0–1.4 manifests retain their historical inventories.
