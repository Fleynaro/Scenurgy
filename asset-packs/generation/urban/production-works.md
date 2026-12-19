# Production works on Russian industrial frontage

The planner adds actual industrial production halls to zoned city plots, using the existing
[Buildings → Industrial builder](../../buildings/industrial/README.md). It does not rename a warehouse, add buildings to a depot, claim an active rail spur, or convert residential or service parcels.

A candidate needs a complete, level and dry industrial lease, including its access envelope,
an existing signed street with a compatible at-grade sidewalk, clearance from other rights, and an owner that can host every mandatory anchor. An explicit `industry: 0` keeps the conventional repair and loading inventory. On a suitable lease a seeded, context-weighted choice uses either a taller monitor-roof works (a simple extraction stack can fit a deeper heavy-production lot) or a lower north-light fabrication hall. Differences include roof structure and clearance, hall width, structural bay count, storefront openings, service stock and side yard. Materials come from the normal procedural provider. No reference photos enter assets.

The truck apron and paved staging strip fit one native road crossing and support the finished hall. A precast concrete or steel perimeter (according to the works and local fabric) has separate genuinely open vehicle and staff absences; no hidden leaf
spans either. The grade staff door links to the existing sidewalk by its narrow independent
native route. In the loading-yard flank the same installed utility providers supply a ventilated
cabinet on its casting, raised extraction unit and multiple supported pipe lengths staged for loading.
They stay out of the truck manoeuvring lane and clear of the staff slabs. Native bounds and indexed stock are preflighted as one group. If a body or fence rejects, resolve the conventional workyard first; only its own successful native course can be allowed to cut the existing curb. The current short lot is meant for a city-side factory or fabrication plant, not a full combined heat-and-power station or refinery. The distinct [thermal station and refinery site planner](industry-siting.ts) still owns
those thresholds, authored large parcels, community setbacks, and its own approach geometry.

Run `npx vitest run tests/integration/vector/russian-production-works.test.ts`. The fixture
uses two different industrial parcels (162 and 194), three native LODs, an explicit zero production
control, a municipal service parcel, a preserved selected workshop pin, and injected native
cabinet refusal. Queries sample actual indexed ramp, slab, pipe supports and staff contacts,
without replacing parts with bounding-box proxies.

References: [Kamsky Cable galleries](https://kamkabel.ru/media-center/gallery/), [a historical overview with a production-hall and yard view](https://www.aluminas.ru/upload/documents/Kniga_90_let_aluminievoy_otrasli.pdf#page=37), [Perm CHP exterior](https://commons.wikimedia.org/wiki/File:Perm_CHP-6.jpg), and [Samara polytechnic archive industrial panorama](https://samgtu.ru/uploads/gazeta-file/2016_1-d2a4b0694c.pdf#page=6) (architecture and allocation reference only).

## Thermal stations and refinery compounds

These larger fictional sites remain separate from the street-facing factory stock.
Draw an **Industrial** district with positive industry intensity, or paint suitable
industry context beside a physically level authored street. The signed city footprint
is a population proxy, not a row of houses: a work district inside it may qualify only
when its full separation band belongs to industrial ground. The two programmes retain
different capacity, access and community-clearance thresholds, and seed variation can
leave a valid district without a compound. No fallback occupies a different district.

The site and entry own a single release: a blocked pin, wet throat, protected smaller
plot or unsupported road leaves neither the complex nor a dangling kerb cut. Once the
exact native compound is approved, an indexed approach ties its wearing course to
the signed outer sidewalk lip, and one 3.8 m vehicle slot lowers the existing curb
on that bank. The receiving road and the complete plant may have different signed
owners. The asphalt course is not a broad new street, does not move the source line,
and uses the same lowering geometry as established local workyard drives.
The thermal gate's procedural leaves start open for these committed layouts; Models
retains its default closed pose. Separate employee portals and operating traffic are
not part of this compound entrance.

Run `npx vitest run tests/integration/vector/industry-gates.test.ts tests/integration/vector/industry-compounds.test.ts`
for both native sites on three LODs, the geometrically clear leaves, tyre-height
continuity, street-first owner dependency, inland work district, and rejection
cases for a pin, water, service strip, and an explicit zero. This scope checks
yard support and smoke outlets; it does not simulate truck schedules or plant operation.

## Compact workyard equipment and enclosure

A small signed Russian industrial parcel can keep its original bay and access
while still reading as a working address. A storage shed has two batches of
bearing-supported pipe stock. A repair workshop uses a lowered ventilation skid
and switchboard instead, both on the flank of its existing raised paving. No
vehicles, public landscaping, or duplicate factories are added. Select a
seeded working side, try the other side only if local ownership demands it, and
protect the shared central drive from the actual indexed hulls.

Well-fitting parcels receive a whole perimeter of rolled or precast stock with
an open truck mouth. If a fence course belongs to a different page, the planner
never publishes half a new fence; equipment, where it still fits together,
stays on the native paved bay. A rejected native outfit keeps the existing
hall, curb connection, and vehicle lane. Purely inferred yards and explicit
zero-intensity settings retain their original contents.

`npx vitest run tests/integration/vector/russian-compact-industrial-outfit.test.ts`
checks two native street layouts around a thermal plant, physical supports
at all local LODs, the open working mouth, and a provider refusal.

## Shared access for small logistics plots

The [compact logistics programme](industrial-logistics.ts) is a last offer
for an otherwise empty frontage inside an explicitly industrial Russian
district. It does not remove a working warehouse, filling station, public
walk, pin or planted site. A hard veto or `industry: 0` still withdraws the
offer. Rejected optional stock does not leave either a stub apron or road cut.

Short addresses are loading/exchange yards, not miniature factories. Their
native weather roofs stand over a dedicated work-side path and separately
supported equipment or material loads. The operating pair outside the cargo
roof remains independent. The signed full-width private apron maintains a
6.4 m central feed and the original 3.8 m public driveway; the paved 1.72 m
staff strip connects the public walk to its own canopy. Whole steel or cast
courses appear only if every section stays within the surveyed owner. No
unmanaged loading on the public road or claim of HGV turning is made.

The [native regression](../../../tests/integration/vector/russian-logistics-yard.test.ts)
checks two distinct street arrangements, both yard programmes, actual indexed
support and motor/foot approach, explicit withdrawal and simulated stock
refusal. Native roof size, stock, fabrication and lateral side are independent
seeded roles within the existing dry grade and proof constraints.
