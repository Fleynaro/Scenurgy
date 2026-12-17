# Municipal service frontage

An explicitly painted modern Russian service district can reuse an otherwise vacant, rejected housing plot as a municipal vehicle maintenance site. A depot for road vehicles does not require or generate tram tracks. Explicit railway depots and heavy industry keep their own rules.

A continuous service zone must own the complete parcel, driveway and side and rear separation strips. A parcel large enough for a single through-contact apron and multi-bay maintenance hall can put a staging strip on either flank. Garage width and bay count respond to available land, while the seed and local cost influence which frontage, roof and door types are used. The result is not a hard-coded block or one preset per district. No vehicles are instantiated.

The scheme reuses the industrial site's bearing, dry-ground, utility, neighbouring-drive, owner and existing-road checks. It never replaces an accepted commercial programme, authored pin, mixed site, residential override or protected land. If either the hall (including at least two real framed entrance openings) or apron fails native validation, no access tablet is retained. The successful reconstruction is level-ground only: this implementation does not terrace steep slopes or invent a new access street.

Native regression: `tests/integration/vector/russian-fleet-maintenance.test.ts` measures the built gates and wheel contact from the road to each opening, with separate receiver, zoning and regional controls. Existing bulk-industry and tram-depot tests cover the distinct uses.

## Small independent work yards

A fully painted Russian industrial district does not need wide twin-hall
frontages everywhere. Where a household cannot be admitted, a narrower
level frontage may fit one existing warehouse or machine-workshop asset
and a straight light-van apron. Wider two-hall courts still take precedence.
The occupied street frame and local cost/seed govern size, roof, wall finish
and industrial role; the parcel does not inherit a nearby depot's geometry.
All the road, utility, land-use, pad, owner and native gate checks are shared
with the wider loading court. A building or apron that fails native fit leaves
no public kerb cut, and a compatible shop or authored pin is never replaced.

## Split pedestrian arrival

A fitted ordinary workshop or road-fleet hall may have a real outer staff
entrance beside, never through, its loading route. Select the occupied hall
and its outer flank relative to the existing yard, not the seed or the
city's compass. Check the retained van bays, width of the actual slab,
pinned/protected land, and native joint before activating the paired feature.
The vehicle throat, grade, frontage fence and former receiving road remain
unchanged. The small gap beside the taper receives only the narrow staff
walk; the rest remains undisturbed. A provider that rejects either enhancement
leaves the complete original hall and apron.

See `tests/integration/vector/russian-industrial-staff.test.ts` for contact
through the physical taper, two distinct useful types, mirrored placement,
unchanged vehicle clearances, and an unavailable staff-paving control.
