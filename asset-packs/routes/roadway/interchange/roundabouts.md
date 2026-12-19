# Annular roundabouts

The Roadway gallery includes **Four-arm annular roundabout**. An editable node
uses **roundaboutRadius** for the outer edge of the mountable stone apron,
**roundaboutAnnular** for the genuinely circular outside kerb, and **setback**
for the surveyed mouth cut. These are not different textures over one
intersection. A graph with the radius but without the annular flag may still
author a mini treatment, retaining the existing junction's outside shape; the
city does not automatically insert that treatment.

The annular curb uses a true circular edge between adjacent mouths and
analytic tangent fillets into the exact straight carriageway and footways.
Its dimensions are measured before admitting the plant island and raised
splitters. The 3- and 4-arm builder rejects overlapping flares, too little
space beyond the circular lane, skew overlaps, a one-way incident line,
bridges and separated guideways. Approaches can have different bearings and
dimensions where their measured treads and pedestrian banks fit. Bolted
decorations or paint never stand in for physical geometry. The island and
splitters cut away asphalt, with the same collision at every LOD.

Modern Russian city generation looks for a sparse, suitable subset of
existing **four-arm** local intersections, and validates clearance before it
relocates their trimmed sockets. It then reserves the full annulus and both
sides of every approach, not just the roads' axes. Widths and verified
receiving spans stay intact. Drawn roads, explicit points, protected land,
rail corridors, nonincident nearby streets, wet areas and sculpted ground can
veto the optional retrofit; the ordinary junction remains if the shape
doesn't fit. In a generated seed-121 sight line the 5.2 m apron radius and
4.35 m circulating band give an outer road radius of about 9.64 m. Each
approach has its own raised splitter, lowered crossing and real yield sign.
The turnout need not retain the exact automatically chosen lots, trees or
objects displaced by the enlarged public road reservation.

This is the medium single-lane form for game vehicles, not a real engineering
specification, a highway interchange, or simulated autonomous traffic.
