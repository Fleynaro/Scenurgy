# Archived settlement fixtures

[Regional hold v1](regionhold-v1.json) is the original zero-origin
reservation batch and terminal receipt, exported from the previous
unmodified 1.0 opt-in edition. The large original terrain batch is not
duplicated here. The [test](../site-regional-hold.test.ts) recreates it
through the original Standard planner/installer at seed 809253 and
requires its exact checkpoint hash before appending the archived
suffix and invoking normal World recovery. Do not regenerate this
file using the centered edition: a chart change must not reinterpret
archived occupancy.
