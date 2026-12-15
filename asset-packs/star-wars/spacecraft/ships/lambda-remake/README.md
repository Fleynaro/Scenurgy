# Lambda-class T-4a · Mesh remake

[Ships](../README.md) · [Provenance and reproduction](../../../../../tools/lambda-remake/README.md) · [Original procedural model](../lambda/README.md)

A separate experiment for **Models → Star Wars → Lambda-class T-4a · Mesh remake** and the flight catalog. It does not replace the sibling `lambda` card or change its saves. This branch includes the compiled geometry for a working checkout. The raw GLB and authoring files are not included or needed at runtime.

Adapted from [Imperial Shuttle (Lambda-class T-4a) - Star Wars](https://sketchfab.com/3d-models/imperial-shuttle-lambda-class-t-4a-star-wars-8312856f2c794c569ea6978f2c90bc99) by [Quiznos323](https://sketchfab.com/quiznos323), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). See the [separate mesh license and modification notice](LICENSE.mesh.md). The geometry is not cleared for commercial use.

## Controls and architecture

- [Dimensions and colors](contract.ts): scale 88–115%, upper fin and side foil length 80–125%. At 100% the Near geometry preserves all 24,484 indexed source triangles. [Geometry](geometry.ts) remaps only distal sections around stationary roots; transformed normals use the inverse transpose. Medium retains 23,460 triangles, Far 13,972. The Eco geometry ceiling suppresses interior ribs even at Near.
- [Deployment](rig.ts): fold, gear travel and ramp each 0–100%. The fixed dorsal fin stays attached to the hull. The two side foils travel 150° in opposite directions, the well covers shift and open before the feet extend, and the ramp telescopes under its rotating parent. Controls are independent for inspection, not a landing autopilot; raise the wings before using the parked stage.
- [Presentation](builder.ts): panel contrast, paint wear, gloss, glass opacity and engine brightness each have their own controls. Hull, plate, primer, bay, upholstery, glass and engine tints are editable. New enamel, panel, metal, polymer, cast and glass surface stocks use the common material-quality system. No GLB, authored PNG, foreign skeleton or clip is loaded by the game.
- [Structural contract](construction.ts): 366 named surface regions including the recessed aft apertures, windshield, distinct seat cushions, upper fin, hinges, ramp and contact pads. Coarse boxes and named ports are separate from pick surfaces. Contact geometry is conservative, not a walkability guarantee. The [flight projection](flight.ts) derives a pilot from the actual left seat; hardware details are decorative.

[Native camera recipes](hd-review.json) include three-quarter flight, arrival, threshold, transition and rear views. [Integration checks](../../../../../tests/integration/assets/lambda-remake.test.ts) exercise stock and edited presets, selection, LOD and deployed landmarks; they do not prove every possible intermediate clearance. Flight registration and native model construction are covered; an interactive SpaceSim session was not validated. At 100% scale in the Arrival preset, the lower ramp edge is 25.3 mm above the deck, preserving the reference clearance. Character walkability and boarding are outside this check.
