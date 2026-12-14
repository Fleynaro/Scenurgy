# Furniture geometry quality

[Geometry reviews](../README.md) · [Furniture pack](../../../asset-packs/furniture/README.md)

Near, HD materials and identical views in the [review plan](plan.json).

- Upholstered armchair: [Standard](armchair-standard.jpg), [Ultra](armchair-ultra.jpg)
- Turned pedestal table: [Standard](pedestal-table-standard.jpg), [Ultra](pedestal-table-ultra.jpg)

To reproduce, run from the repository root:

```sh
node tools/provider-fixtures/asset-review.mjs /tmp/furniture-geometry-review docs/geometry-quality/furniture/plan.json
```
