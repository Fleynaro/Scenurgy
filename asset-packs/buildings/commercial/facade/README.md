# Commercial elevations

[Commercial building](../README.md) · [Building rules](../../AGENTS.md) · [Construction contract](../../../../packages/asset-sdk/README.md)

This is a local geometry operation within the building provider. Floor massing supplies the directed straight edges of a clockwise inner perimeter. The floor plan owns its partition contacts and clear entry and link stations. The elevation uses those constraints to fit and label stock in the per-request [draft](../../houses/draft.ts). It owns no renderer resources, persistent state, scene rules or separate provider registration.

## Controls

[controls.ts](controls.ts) supplies the same defaults and domains to the recipe validator and editor. The unitless controls range from zero to one. Glazing changes opening size, rhythm changes pitch, curtain wall changes the balance of opaque wall and shared glazing, and storefront lowers the street sill. The profile selector admits automatic style influence, punched openings, ribbons, round and pointed heads, and lattice. Frame depth and mullions control joinery. Signage, canopy, awnings and columns articulate the public frontage. Ornament, bands, fins, bracing and screens affect the secondary structure. Numerical defaults are declared once in the schema.

A wall uses metres. Horizontal station increases along the supplied segment, elevation starts at the finished floor, and positive depth is outward from the exterior skin. Apertures and their contacts must agree across visual levels. A link to another building requires the full door clearance without any projecting street fixtures. The building owns global admission, material bindings, support, attachment, collider and resource checks. Static fittings do not imply an opening action, structural certification or an operating shop.
