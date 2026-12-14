# Settlement construction

[Settlement pack](../README.md) · [Specialists](../specialists/README.md) · [Stock descriptions](../semantics/site-stock.ts)

[Site geometry](site/README.md) builds terrain, roads, water, buildings and outdoor equipment from one checked site recipe. Local dimensions and contact offsets are also read by the planning and verification paths. The reservation covers all rendered levels, including projected roofs and trim. A decorative mesh cannot enlarge a reservation after placement.

Standalone historic structures retain their own versioned modules in the parent pack. Their existence does not install a new semantic rule. Recheck the [reservation suite](../../../tests/integration/settlement/site-reservations.test.ts) if any envelope or stock geometry changes.
