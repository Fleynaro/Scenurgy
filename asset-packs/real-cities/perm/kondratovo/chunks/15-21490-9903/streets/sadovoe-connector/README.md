# Southwest Sadovoe cross-drive, road 15231247

The short connector between 6492848 and 18975695 has a **north-only paved
walk** and a narrow unpaved southern edge. Both curb profiles are visible from
the western and middle public road stations (references ending 1527 and 1531);
the opposite overall view (1493) shows the near exit and worn grass. We do not
copy the parked vehicles, unreadable patches, unknown utility fixtures, or
the neighbouring distant blue/red roofs.

The nearby archive stations are offset sideways from the imported road by
roughly three metres. Relative widths (rough estimate) are transferred onto
the **unchanged** road axis and the original southern lawn 1667475 is kept.
The additive asphalt/footway/verge are the uncovered fragments only. Thin,
separate curb geometry fades at both ends, clear of the actual junction
centres. No duplicate grass over the source polygon, and no new through route
or navmesh changes.

The north walk has a raised worn pavement; the south side has a thinner curb
and sparse blades over its known residual strip, not another pavement.
The verge meets the old grass polygon at its actual boundary rather than
leaving a narrow gap between the two independent surfaces. Draw
it once in x-3-z-2. `python compile.py --check` verifies deterministic local
triangulation against the original archive geometry.
