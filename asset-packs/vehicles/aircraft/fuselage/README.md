# Fuselage and cabin

[Aircraft builder](../README.md) · [Vehicle pack](../../README.md) · [Construction contract](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#builder-owned-construction-optics-fracture-and-lod-mandatory)

This worker-local module owns the centre body from tip to tip in aircraft metres. X is transverse, Y is height above ground, Z points forward. The longitudinal fraction runs **backwards** from nose 0 to tail 1. The common section function in [profile.ts](profile.ts) is also the attachment datum for the aircraft layout. [Controls](controls.ts) lists every authored domain, display unit and default.

The invariant is that shell, apertures and fittings sample one section law. Independent recombinations reserved for checks include a twin-deck boom with open exits and a squared spindle with glazing. Removing the glazing count must remove both the panes and their holes. A style or preset name cannot place a seat, cut a door or change the body algorithm.
