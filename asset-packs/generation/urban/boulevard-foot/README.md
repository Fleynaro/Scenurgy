# Boulevard foot links

Part of the [urban generator](../README.md). This is a short public pedestrian trip: enter from
a retained neighbourhood footway and join an existing planted collector/arterial promenade
without crossing a motor lane. It is neither a car entrance nor a way to fill every empty parcel.

The [planner](./plan.ts) first matches a residential walking catchment and a road with a
different network role. Only after matching that use does it consider actual sidewalk sockets
and exposed, hard-paved receiver edges. [Indexed stock checks](./support.ts) keep soil on the
same planter actor out of the landing search. It inherits the public walk ownership path in
frontage/infill, does not reallocate houses, roads, land use or water, and conservatively rejects
protected or unsupported land. Both ends must have just over 1.36 m of clear normal width.

[Geometry](./paving.ts) takes a bounded cubic curve in local metres and its endpoint heights.
Adjacent pieces preserve their old meshes, the new paving has open ends, and its top and skirts
remain independently indexed. No drive or traffic-lane material, baked illumination, props or
new spawns are added to the connector. Rejecting missing access is intentional.

Status: isolated candidate. The smallest existing River Town fixture has a confirmed hard
pavement receiver beside a main boulevard; the candidate must still be verified on exact
public entry, Near/Mid/Far, both owner orders, an independent shape and a real visual review.
