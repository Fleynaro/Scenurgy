# Indoor objects and furniture

[Asset packs](../asset-packs/README.md) · [Builder acceptance](../asset-packs/AGENTS.md) · [Asset SDK](../packages/asset-sdk/README.md)

This is the implementation inventory, not a claim that objects are already available. Each entry must have its own stable builder ID, folder, controls, example assignments and generated README render. Recolors, size presets and variants of one builder do not count as additional objects. General chair and table recipes already installed by Interior remain readable with their historic lock; the new stock offers more specific construction families without redirecting those IDs.

## Separate packs

- **Furniture** owns objects that primarily create room-scale supports, storage, seating and bedding, plus associated fittings. The pack exports its own schematic asset providers and a lazy Gallery entry; it does not own room topology or placement rules.
- **Indoor props** owns loose items and smaller mounted fixtures used in kitchens, houses, bathrooms, desks and workshops, plus indoor appliances. The six homeware categories and five technical categories are organized separately; one pack-level Gallery entry delegates to both inventories.
- In both packs, materials, finishes and geometry are separately composable. Concrete style examples remain data assignments. Choose applicability by physical construction, not by a global style selector. Low-level enum fields may select a single component or construction profile.
- Floor-standing cheval mirrors and functional linen chests are not renames of small mounted mirrors and decorative tabletop chests. Fixed wall towel rails and freestanding towel stands must visibly have different supports and attachment semantics. The handheld lantern and simple candlestick are separate sources with different construction; dynamic flame is not required here.

## Inventory

### Furniture — 50

| Category | Ten base objects |
| --- | --- |
| Seating | Dining spindle chair, armchair, rocking chair, office task chair, high chair, bar stool, backless stool, footstool, hall bench, pew |
| Lounge and sleep | Sofa, corner sectional, chaise longue, daybed, standard bed, four-poster bed, bunk bed, crib, rocking cradle, hammock stand with sling |
| Work and dining | Expandable dining table, pedestal table, coffee table, console, writing desk, rolltop secretary, drafting table, dressing table, workbench, lectern |
| Storage | Bookcase, wardrobe, dresser, nightstand, linen chest, sideboard, china cabinet, filing cabinet, shoe rack, wine rack |
| Fittings | Coat tree, wall coat rail, room divider, cheval mirror, wall shelf, towel stand, clothing valet, kitchen island, serving trolley, plant stand |

### Indoor props — 100

| Category | Count | Base objects |
| --- | ---: | --- |
| Kitchen | 10 | Kettle, saucepan, frying pan, stockpot, colander, cutting board, rolling pin, whisk, ladle, grater |
| Tableware | 12 | Dinner plate, bowl, teacup, saucer, tankard, wineglass, pitcher, teapot, fork, spoon, rounded butter spreader, salt shaker |
| Housekeeping | 8 | Broom, dustpan, bucket, mop, laundry basket, scrub brush, washboard, clothes hanger |
| Bath | 6 | Soap dish, soap dispenser, toothbrush, toothpaste tube, towel rail, bath sponge |
| Decor | 8 | Potted plant, vase, candlestick, picture frame, wall mirror, hourglass, decorative chest, incense holder |
| Soft goods | 6 | Throw pillow, rolled towel, rug, draped curtain, folded blanket, woven placemat |
| Workshop | 10 | Wrench, screwdriver, pliers, hammer, tape measure, spirit level, hand drill, bench vise, paintbrush, tool case |
| Electronics | 12 | Desktop computer, keyboard, monitor, mouse, laptop, integrated circuit, wire, smartphone, radio, camera, headphones, loudspeaker |
| Lighting | 6 | Light bulb, desk lamp, oil lamp, indoor lantern, pendant light, wall sconce |
| Office | 10 | Pen, pencil, scissors, stapler, ruler, notebook, inkwell, typewriter, abacus, calculator |
| Appliances | 12 | Refrigerator, microwave, cooker, toaster, blender, coffee maker, washing machine, iron, table fan, sewing machine, hair dryer, rotary phone |

## Acceptance and reporting

- Each item is independently discoverable and editable in the normal Gallery. Its example values are ordinary seeds and parameter overrides. Shared shape generators are desirable; a special case keyed on display name, demo seed or a style label is not.
- Admit a milestone only after it includes real positions, indices and material/part mapping, at least three measured representational levels, and an inspected generated view. Keep all controls documented, including units, defaults or admissible values and which parts they affect.
- Test unique discoverable IDs, geometry validity, fixed identities on shared surviving parts across LOD, expected budgets, hard parameter rejects where relevant, and held-out changes with geometric effects not merely material color. Document native optics/collision evidence separately from render coverage. Do not claim real-time simulation, mobile timings or World installation if a model only has a Gallery projection.
- Keep examples and documentation assets compressed and local. Use independent short runs and a shared browser budget. Carry any real remaining gap in the milestone report, not as an implied pass.
