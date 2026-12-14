# Indoor material inspection

These are additional 1024 × 576 Babylon/Chromium HD views, separate from the
catalogue-wide review. Compare upright wood and horizontal slats on the
[rocker](rocking-chair.jpg), wood, enamel and metal on the [kettle](kettle.jpg),
and moulded polymer, metal and cloth on the [radio](radio.jpg).
The radio crop deliberately favours the housing, grille and dial.

To recapture into a **new** directory, from the repository root:

```sh
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1024 \
  node tools/provider-fixtures/asset-review.mjs review-indoor-hd docs/materials-hd/plan.json
```

For a direct quality comparison change only `quality` in a copy of the [plan](plan.json).
Keep the same preset, camera, geometry LOD, context and output size.
The light and contact shadows are rendered, not embedded in a material.
