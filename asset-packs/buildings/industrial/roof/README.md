# Industrial roof construction

[Industrial building](../README.md) · [Controls](controls.ts) · [Seven-view comparison](../levels.jpg) · [SDK](../../../../packages/asset-sdk/README.md)

[The roof pass](index.ts) receives the requested draft and one positioned hall. It is a deterministic, job-local component of the [building survey](../survey.ts). Its parent group owns cover panels, soffits, glazing, ventilators and framing. The collision pass uses the Near stock once during preparation.

[RoofFrame](frame.ts) rotates the hall into local metres with u across the ridge, Y vertical and v along the ridge. The inner wall, outer wall and eave have separate offset contours. A quarter turn rotates all three about the hall centre. This keeps the eave projection constant normal to a chamfer. Adjacent cuts within 0.2 mm snap to the same vertex so a tangent strip cannot produce a sliver after conversion to Float32.

[Profile selection](profile.ts) honours an explicit section first. In automatic mode a style above half strength can override the programme suggestion. A hangar initially prefers a barrel and a mill prefers sawteeth. Neither rule needs to know the example name. Each swept section consists of ordered planar intervals. For interval [a,b] the lower skin interpolates the two end heights at (u−a)/(b−a). Adding the same vertical 160 mm gauge to each endpoint closes a fold without a normal-offset gap.

[Daylighting and ventilation](lights.ts) split intervals around actual roof lights and cowl wells. The two skins and their returns share the cut. [Standing seams and frames](ribs.ts) use the same spans and omit ribs through wells. [Radial covers](radial.ts) step the wall contour inward to the lantern. Varying height and radius across the rings distinguishes a cone from a dome. The wall ring and the feature addresses survive changes in detail.

The main cost grows with strip count and contour length, or ring count times contour length for radial covers. Up to 36 seam rows are shared across the compound. Mid keeps a subset and Far drops them. [Contact fitting](contact.ts) follows the actual gradient of each weather panel or glazed light. It uses one box for aligned rectangles and bounds variable-width faces by at most twelve inclined strips. The bound may extend slightly outside a rounded edge. These contacts carry the owning part ID. Optical queries use the rendered triangle ranges.

Run `npx vitest run tests/unit/industrial-roof.test.ts tests/unit/industrial-contact.test.ts`. [Skin tests](../../../../tests/unit/industrial-roof.test.ts) check ten forms and 150 fitted combinations. [Contact tests](../../../../tests/unit/industrial-contact.test.ts) inspect panel and glazing support and probe each vent centre. See the [whole-asset measurements](../verification.md) for the construction record and upload costs.
