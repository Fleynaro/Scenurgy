# Ordered course observation

[Settlement specialists](../README.md) · [Public observation](index.ts) · [Cold and native test](../../../../tests/integration/settlement/site-course.test.ts)

A hard painted road means **supply this line**. A connection means **offer a walk**. Neither means **use this line on that walk**. `observeCoursePassage` checks a separate, explicit directed query over an existing survey. It is read-only: no deployed catalog gains an operation, no geometry or history is regenerated and no consumer acquires authority. No LOD is supplied by this nonvisual reader. It requires a complete near draw and a separate ground contact stream.

- The caller supplies the admitted source correlated to the deployment and recipe. A recovered survey alone has lost the shape identity; never invent it from the tiles. This reader checks catalog, extent, resolution, direct hard relationship and matching projected samples, not a command signature.
- Give the exact path shape key, endpoint role IDs and **inclusive zero-based vertex indexes**. For example, `{ from: "mill", to: "inn", course: "course.bank", first: 3, last: 1 }` requires 3 → 2 → 1, including all intermediate cardinal stations. Per-segment replay uses the same boundary tie as paint. Coincident named edges and retraced slices are ambiguous. One perpendicular intersection is not.
- A query with `crossing` also needs the corresponding direct mandatory named trip. Both actual dry landings and all intermediate bridge stations must lie on the slice. Unlabelled wet runs and stacked upper/lower, tunnel or overpass questions are unsupported by this single-height representation.
- The approach search starts at each selected provider's real entrance station. It tries each priority order with the other's terminal reserved. The two approaches cannot reuse a station or re-enter the forced part. Failure to find disjoint approaches is not proof that no allocation exists.
- The reader requires upward indexed, owner-correct path or deck triangles: two per ordinary hub, six per chamfered deck, four per half-arm. Width and height interpolate between actual landing rims. Face order and cyclic rotations are immaterial. Missing, wound backwards, duplicate, wrongly attributed or height-shifted triangles cannot substitute. Optical and contact streams must agree separately. This is not a capsule-clearance certificate.

Bounds per query: 16 paths of up to 64 vertices, 100,000 shared DDA visits, 48 × 48 grid, two pairs of breadth-first searches, 65,536 distinct running-surface XZ corners, 512 material batches and 600,000 faces per stream. This is an on-demand verification pass, not per-frame work. Run `npm exec vitest run -- site-course --maxWorkers=1 --minWorkers=1`. The regression walks both axes and a reversed bent course in actual native physics and independently severs viewer and collider faces while the competing walk still exists.

## Optional hard passage (genesis only)

An embedding can explicitly install [promenadeSitePack](demand.ts) and provide a [courseReader](../../../../apps/client/rendering/site/course.ts) in an isolated empty right-handed Havok V2 scene. This is **not** a default catalog, menu entry or old-save upgrade. Install the exact same pack objects in both host and worker. The observer above remains independently usable without this authority.

Supply a single hard `promenade:along(from, to, path, first, last)` on two explicit entrance roles. Use the same ordered pair in exactly one direct `site:connect` for dry roads, or `reach:via` for a wet passage. For the latter install the distinct crossing specialist too and declare the deck using `reach:cross`. A shared river name, another surviving deck, a group role, or a different route painted through the same region cannot substitute.

### Search versus authority

Before placement, the [course domain](domain.ts) narrows only the required
deck for a directed wet journey. Its original territory may contain several
different painted crossings, including a cheaper one on the wrong road.
Each legal span has two dry ends and at least one wet station, all on a
single straight, contiguous portion of the directed slice. Thus every
station of a legal span belongs to at least one consecutive in-mask straight
triple. The union of those triples preserves endpoints, bends at landings
and every possible wet length, including reversed travel. After the bounded
path projection this uses one byte per grid station and a linear scan of the
slice and mask. With no eligible triple, placement cannot supply this span.

This transient subdomain goes to local or worker search, not to storage or
to the final survey, course or native readers. A sibling deck keeps its own
full mask. No directed wet journey means no change to the search input.
The union cannot encode adjacency: neighboring runs could still admit a
shortcut that is not contiguous in the named traversal. The final itinerary
rejects that assignment. Search does not yet enumerate every combination
of runs or recover every possible alternative after later readback fails.

### Detached entrance alternatives

One ordinary assignment can serve every connection yet force the approach to
enter a required detour halfway along it. On a new, named-deck survey only,
[terminal search](terminals.ts) may try the two exact endpoint facings, then
each by itself, when the initial ordinary assignment was independently valid
and **only** the disjoint approach legs were missing. These alternatives are
distinct within that placement. There is no search for a substitute stroke,
river, bank, deck or provider. A first passing answer is retained as is.

The [free-turn test](terminal-domain.ts) is conservative. A point fixes a
centre, not a facing. A fresh square dry stock entrance can face a neighbouring
stroke terminal without moving the parcel. A service binding, directional
predicate, other incident connection, externally implemented role, observed
pose, signed frontage, named deck bearing or unknown orientation constraint
cannot authorize that change. No geometry, grade, anchor or road is edited.
The ordinary [placement constructor](../../site/contact.ts) uses the original
role and each new proposal must pass the complete survey, assessment, provider
and ordered-route checks before the one independent native decision.

For each attempted orientation pair, reserve station and mask work from the
same delivery's projection allowance before any construction. The four dry
breadth-first searches cost at most 16 neighbour probes per cell. The
measurement audit counts those actual visits within the reservation, not in
addition. Each near and far stock face emitted during the ordinary extent
verification and each negotiated assessment consume extra units. Failed
trials still debit the account, including on cancellation. The transient
`settlement:site.entrances` observation reports balances, not replay data.
Neither a failed native challenge nor a stale observation can become a hint
to move an existing doorway. This is not exhaustive search over all poses.

### Independent physical checks

An installation can bind one `roadProfile: "clear-rim/v1"` in its
[stock catalog](../site/installation.ts). The old cap cut away 23% of
the half-width at each corner. At a 1 m pitch this left just 279 mm
per side where the bridge hub meets the arm, even though a centred
walker could pass. That edition is still reconstructed exactly. The new
[section](../../site/road-profile.ts) limits the cut, not the ramp length:
the 337 mm pedestrian envelope on each side survives storage in both
binary32 streams. The [reader](panels.ts) checks both signed intervals
and requires the corresponding indexed triangles in each stream.
[Transverse probes](../../../../tests/integration/settlement/site-exploration.test.ts)
and [cross-edition substitutions](../../../../tests/integration/settlement/site-course.test.ts)
test this separately from the centred native walk. The profile is not a
director flag, a default upgrade or a guarantee of arbitrary lateral motion.

The optional edition always retains the single [typed source carrier](../site/typed-source.ts) even when no new operator is used. This prevents deleting a dry trip's entire source to impersonate ordinary road paint. Genesis and recovery check the command fingerprint, authoritative scope, exact projections and actual owner bindings. A station-only route is a cheap rejection screen, never a certificate.

1. The host binds a fresh [job](activation.ts) to the World, timeline, prior revision, intent, catalog, terrain owner, frame and the actual provider recipe digests and poses. A transient nonce prevents mixing two identical readings. It never influences a choice, a recipe or any replayed event.
2. The [geometry packet](../../../../apps/client/compute/site/packet.ts) carries this digest, not a second ticket. The [worker](../../../../apps/client/compute/site/worker.ts) returns a [content address](digest.ts) of the actual index and vertex buffers, materials and semantic runs. The host recomputes it after transfer. This protects correlation and byte integrity, not against an adversary that controls trusted host code.
3. The host extracts real contact indices, independently checks every obligatory face in both streams and cooks the complete scene. [Native readback](native.ts) verifies actual short vertical hits on every required face (4 mm local cook tolerance, less than the 45 mm path lift), one continuous capsule walk from entrance to entrance and a live terminal recheck after rehash. Missing, wrong-owner, stale, blocked or cancelled evidence does not publish. Every lease is disposed.
4. Cold `restoreSite` receives `{read, signal}` as the fourth argument. It must obtain new materialization, contacts, controller and measurements before exposing the restored record. No saved geometry, publication success bit or observer assertion can replace these steps.

This initial bounded contract admits one walk in a new survey of at most 32 × 32 stations, one complete near page (5 MiB), a 64 KiB canonical typed source, at most 2,048 controller ticks and two physical trials per live delivery. Verification yields during native work. Larger or split requirements, amendments and missing live capability are refused, not shortened or routed to another edition. Run `npm exec vitest run -- site-promenade site-directed-reach site-reach-world site-course --maxWorkers=1 --minWorkers=1`; the [regression](../../../../tests/integration/settlement/site-promenade.test.ts) includes an independently traversed competing bridge, altered surfaces, wrong World, missing carrier and mid-probe cancellation.
