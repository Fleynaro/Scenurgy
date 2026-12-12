# Body and wardrobe

[Human builder](../README.md) · [Construction contract](../../../../packages/asset-sdk/README.md) · [Open performance and animation risk](../../../../docs/PROJECT_ISSUES.md#p02)

[Parameters](parameters.ts) supplies the human provider's editable proportions,
garment cuts, packed sRGB colours and semantic vocabulary. The parent owns
validation, recipe identity, material registration and assembly. These helpers
are pure pack code. They do not register another provider or write World state.

Each scalar is a continuous fraction from 0 to 1. The midpoint of a body control
selects a reference proportion at the current stature and build. Changing leg
length reallocates stature between trunk and legs. Shoulder span, chest volume,
waist and hip width can vary independently. Arm length and thickness, hand size,
thigh and calf volume and foot size act locally. The parent supplies height in
metres and separate frame, muscle and fat blends.

The top, bottom and footwear selectors each admit an explicit `none`. Available
cuts include a cropped tank, tee, sweatshirt, zip jacket, briefs, shorts,
trousers, trainers and boots. Clothing ease increases the space between cloth
and the figure. Dyes, laces and sole colours use 24-bit sRGB. The palette derives
darker edge binding from the main dye, so a colour change keeps matching trim.

The design invariant is one set of landmarks shared by the skeleton and
surface construction at all three levels. A short-legged figure with a broad
waist, high muscle and fat, shorts, long sleeves and bare feet exercises
independent choices. Unsupported cuts must fail recipe validation. Cloth
simulation, anatomical simulation and independent runtime wardrobe objects
are outside this geometry helper's scope. See the parent for integration
status and checks.
