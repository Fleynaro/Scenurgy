# Cab, bonnet and driving position

[Trucks](../README.md) · [Vehicle requirements](../../AGENTS.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Optical surfaces](../../../../docs/SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution)

The cab is a local fabrication stage of the truck provider. It shares the powered unit's deck and steering axles and owns the complete front assembly above and ahead of those axles, including their wheel arches. The chassis owns the tyres and the remaining arches. Dimensions are unscaled right-handed metres, measured from the road below the front face. Positive Y points up, positive Z forward. The cab occupies negative Z. Only the provider applies the unit transform and uniform scale.

[Control definitions](controls.ts) are the source for the editor, spelling, domains, increments, defaults and component vocabulary. [Visibility rules](visibility.ts) hide inapplicable details without changing the assignment. Every percentage is a position in a feasible styling range. Counts are exact. Boolean switches add or remove physical parts and their bindings. The cab has no random geometry or preset dispatch. The parent owns recipe validation, worker cancellation, the support and collision model, optical classification and batching by PBR finish.

The construction invariant is a single belt line, header, door division and deck datum for every panel, seal and actual aperture. A steeply raked four-door sleeper and a short two-door flat front can share the same section equations. A cab too short for the requested door rows and berth is extended during layout admission. A visible closed leaf is a semantic part and does not imply any hinge motion, damage, drive controls or access simulation.

## Using the assembly

[The cab stage](index.ts) receives a unit from the [truck layout](../layout.ts). It appends construction declarations and deferred drawing functions to the per-job [mesh writer](../mesh.ts). It never owns the browser, buffers, workers or registry. [Construction](../construction.ts) converts absolute fabrication datums to parent-relative poses. The cab base attaches to the chassis at half the resolved cab length. Its single kinematic box approximates the envelope. It does not certify an accessible interior or serve as an optical proxy.

The following partial assignment creates a short-bonnet crew cab with paired circular headlights and an independently selectable roof opening. The 400 mm bonnet leaves 2.6 m inside the nominal three-metre cab.

```json
{
  "cabStyle": "snub",
  "cabLength": 3,
  "hoodLength": 0.4,
  "doors": "four",
  "glazing": "split",
  "lights": "twin",
  "roof": "glass",
  "dashboard": "digital",
  "driveSide": "right"
}
```

| Control group     | Geometry and limits                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cab shape         | The six `cabStyle` profiles choose starting angles and proportions. `cabover` and `forward` omit the bonnet. `snub` caps its run at 850 mm. `conventional`, `streamlined` and `vintage` use the full requested run. Corner radius, belt, rake, taper, crown, bow, posts and doors are independent. The layout reserves 1.45 m behind the bonnet, 2.4 m with a second row or a berth, 3.2 m with both. `livery` assigns the roof, lower panels or graphic bands to the secondary colour. A thin waist stripe is independent. |
| Windows and doors | One, two or three forward panes, zero to three wipers, optional quarter lights and rear glass, separately glazed sleeper, solid roof, hatch or skylight. Select trim, handles, steps, grab rails, vents and mirror family. Mirror outreach moves both mounts and pods.                                                                                                                                                                                                                                                      |
| Bonnet and grille | Lid shape and scoops require a bonnet. The radiator has 3–21 primary blades, with perpendicular rows on mesh or utility inserts. A sealed face removes the blades. Surround, badge, bumper, plate and protective rails remain independent. The plate alone consumes the deterministic serial from the truck provider.                                                                                                                                                                                                       |
| Front lighting    | Lamp size works within the gap between radiator and side. Blade, round, twin, rectangular, matrix and vertical pockets share this limit. Fog lamps, daytime strip, 0–9 roof markers and roof projectors have separate switches.                                                                                                                                                                                                                                                                                             |
| Cab equipment     | The visor attaches to the header. The wind deflector, rail rack, horns, work lights, beacons and aerial use the crown. Vertical exhausts can appear individually or as a pair. Switching them off removes clamps and heat shields as well.                                                                                                                                                                                                                                                                                  |
| Driving position  | Left, central or right steering, solo or paired front seats or a bench, optional gear lever, armrests, head restraints and belts. A crew row adds a second bench. Analogue dials and a digital display are alternatives to the plain cluster.                                                                                                                                                                                                                                                                               |

## Construction and optical coverage

1. [Profile](profile.ts) sets the deck, sill, header and roof stations at drawing heights −1, 0, 1 and 2. It reserves a straight span for the door bays before applying screen rake. Interpolate each post between its lower and upper endpoints. Clamping the moving post row by row can kink it and invert a narrow seal triangle.
2. [Shell](shell.ts) and [glass](glass.ts) partition each opening into non-overlapping panel, seal and pane surfaces. A cubic corner cut rounds the aperture. [Stampings](stamping.ts) use paired rounded profiles and a fine-level bevel loop. The material writer batches by finish while preserving primitive ranges. A hit on `truck.cab.left.frontDoor.glass` resolves to that one pane and a hit on its parent resolves to the door sheet. Only the glazing finish transmits light according to [tint](../materials.ts). Reflectors, mirrors, screens and lamp lenses remain opaque.
3. [Nose](nose.ts) sweeps the bonnet from the scuttle to the radiator. The front steering arches follow every steering axle at a 38 mm radial clearance and a 32 mm external moulding. The apron and bumper stop ahead of the nearest tread. [Fascia](fascia.ts) fits the grille, lamp pockets, brackets and badges to the available width.
4. [Equipment](equipment.ts) and [interior](interior.ts) use those same positions for mirror arms, deflector, steering column, seating, bedding, dials and fittings. Each individual occurrence has an address. A change in tessellation does not renumber the doors, gauges, lenses or clamps.

The silhouettes draw on the broad glass and deep header of a Volvo FH Aero, the tall grille and long bonnet of a Peterbilt 389, rounded wings of a ZIL-130, swept glass of a Tesla Semi and the two rows of a double-cab Isuzu Elf. These are proportion references. All geometry, inscriptions and finishes are procedural. No external model, photograph or logo is loaded.

## Cost and verification

The near mesh uses up to 26 arch chords and 24 reflector sectors, rounded pressings, trim and detailed instruments. The middle mesh uses 14 and 12 respectively and drops small fittings. The far mesh uses 8 and 7, keeping the principal glass boundaries, door leaves, arch openings, lamp centres and seat backs. An omitted fitting remains in the recipe and has no coarse triangle hit. Complexity is proportional to selected parts and the bounded subdivisions of their surfaces. Only the requested level is tessellated.

An isolated check of the cab stage at factory settings with plate serial 15 measured 145 logical records. The measurements below exclude wheels, chassis, cargo and trailers. The [truck construction](../construction.ts) owns the whole-vehicle limits.

| Level | Triangles | Position, normal and index bytes |
| ----- | --------: | -------------------------------: |
| 0     |    17,896 |                        1,051,920 |
| 1     |     5,224 |                          315,696 |
| 2     |     1,888 |                          112,704 |

Run `npx vitest run tests/unit/truck-layout.test.ts` from the repository root for the [unit layout checks](../../../../tests/unit/truck-layout.test.ts). See the [truck review](../README.md) for the provider fixtures and camera procedure. In a separate local sweep, 120 assignments at all three levels passed the SDK geometry checks on cab batches and had strictly decreasing triangle counts. The sweep included a maximum-scale vintage crew sleeper, 21 grille blades, triple glazing, twin stacks and nine markers, plus a minimum-width forward cab with maximum rake and roof taper. An unsupported fifth door or a fourth wiper is outside the control schema. These are static display and placement assets. Equipment combinations do not certify real vehicle packaging, crashworthiness, eye visibility, moving panel clearance or mobile performance.

[Development inspection](inspection.jpg) shows a conventional sleeper with vented bonnet, twin stacks, narrow cab and a right-hand driving position. The lower row shows the gauges, pedals, seat belts and rear berth during interior development. These detail views precede the last dashboard clearance adjustment. The assembled production levels are covered by the parent review.
