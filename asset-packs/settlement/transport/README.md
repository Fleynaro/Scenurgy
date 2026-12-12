# Road structures

[Settlement providers](../README.md) · [Physical route evidence](../../../packages/generation/spatial/routes/README.md)

[Planar lane deck](planar-deck.ts) is a finite, directed, straight stock geometry provider.
It takes frame-space endpoints, width and physical thickness from a planner; no city
name, preset or site size enters the algorithm. Visual pavement and structure have
separate material slots, while contact is a welded closed deck. An unchanged recipe
rebuilds from its same frame-local measurements without a renderer.

This stock can be used on either axis and either travel direction. It does not
authorize land grading, structural supports, an approach or a junction. Check the
actual deck against the common road clearance verifier, then verify independently
authorized landings and support before attempting World publication.
