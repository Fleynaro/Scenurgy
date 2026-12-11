# Can the director leave most of the world unspecified?

**Scenurgy · 11 December 2026 · Architecture and correctness review**

Reviewed [`6c23f342`](https://github.com/Fleynaro/Scenurgy/commit/6c23f342b7a384dee5f0c04c7c713272a821ba38) on `stage-1/world-generator`. All source links below refer to that snapshot. [Review index](README.md) · [Issue register](../docs/PROJECT_ISSUES.md#p20) · [Executable examples](#reproducing-the-findings)

## Decision

**Keep the rule system and keep P20 open.** Scenurgy already infers missing objects from a functional request, preserves named pins and tries replacement providers. The largest gap is the choice of *which* objects may participate. It can reject a solvable request before geometry runs. In the opposite direction, a checked plan can still produce geometry outside an explicit boundary.

The director's sketch provides a useful acceptance test. Allow a painted patch, one pinned object and an activity anywhere in scope. Add detail only where the requirements leave a choice. A hard mark must survive publication, recovery and construction. An unmarked area gives the planner freedom. A compatible object may be used only within the applicable ownership, identity, capacity and reuse policy.

| Priority | Finding and consequence | Evidence boundary |
| --- | --- | --- |
| High | [R1](#r1) A lamp extends 13.96 cm beyond the edge of an accepted world | Stock site host, recovered plan, generated vertices |
| High | [R2](#r2) A derived capability can lose its mandatory next check | Real solver with a small independent catalog |
| High | [R3](#r3) A seated workstation passes with a 1.74 m seat-to-top difference | Independent provider in the host test installation |
| High | [R4](#r4) Two explicit facing exceptions break a later read-only request | Stock furnishing, live and recovered journals |
| High | [R5](#r5) The same hard predicate works when inferred and fails when authored | Stock furnishing, plus a related site guard limitation |
| High | [R6](#r6) Two possible owners stop search before either can be tried | Stock site host, explicit positive and negative controls |
| High for P20 | [R7](#r7) A second command cannot complete a partly furnished world | Host authority and revision checks, follow-up deliveries |
| High | [R8](#r8) A certified crossing stops the default walker | Stock scene, recovered surfaces, native Havok traversal |
| Medium | [R9](#r9) One extra prohibition lets the planner find a bridge it previously missed | Stronger witness checked against the original request |
| Medium | [R10](#r10) An idle rock requires an entrance | Stock request plus an isolated solver control |
| High for extension | [R11](#r11) A compatible registered provider can still be unreachable in the player | Catalog, host, worker and renderer trace |

High means a correctness failure or a blocker for the named generalization claim. Medium means a repeatable avoidable refusal with a restricted scope. These are review priorities. The [project register](../docs/PROJECT_ISSUES.md) owns issue status. No implementation change or gate closure is implied.

## Where the goal lives

The director can keep thinking in terms of `state(N) → state(N+1)`. During planning that state contains **what is known, what is still required and what remains a choice**. A goal is an outstanding requirement. A rule can add one. A provider can propose a way to satisfy it. A measured result can settle it or send the search back to an earlier choice. Only the [checked proposal is committed](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/generation/execution/coordinator.ts#L248-L272). The intermediate states belong to a planning attempt.

### Three real rule chains

| Starting input | What the installed rules infer | What still needs evidence |
| --- | --- | --- |
| `layout:seatedWork()`, no named roles | A work surface with `seatedUse`, then seating assigned to it. Assignment entails access and a default orientation. Access entails clearance. [Creation](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/layout/policy.ts#L39-L66) · [Checks](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/layout/policy.ts#L76-L98) | Bodies fit, the directed pair is accessible and the applicable facing requirement holds. R3 identifies a missing measurement. |
| `ingress:connect()`, no named roles | A served area and a passage for that area. [Pack rules](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/semantics/access-policy.ts#L33-L61) | The [same goal on dry and wet ground](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/access-goals.test.ts#L26-L79) exercises different realizations. This host path has its own installation. |
| `site:provide.work()` on a surveyed site | A work role, a rest role and `servedBy(work, rest)`. [Scope and dependency rules](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/policy.ts#L94-L128) | A table and a compatible seat or bench have to meet [contact and facing requirements](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/contact.ts#L23-L79). An [idle concrete table](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/site-composition.test.ts#L799-L822) can remain unequipped. |

A useful shorthand for the first chain follows. This is explanatory pseudocode. The public operation names and the role types come from the [interior pack](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/layout/policy.ts#L4-L36).

```text
seatedWork()       → require a WorkSurface s and seatedUse(s)
seatedUse(s)       → require Seating t and assigned(s, t)
assigned(s, t)     → require needsAccess(s, t) and normally faces(s, t)
needsAccess(s, t)  → require usable(s, t)
```

The difference between `normally` and `require` matters. A director can turn one seat away while keeping access mandatory. [The stock test](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/furnishing-facing.test.ts#L40-L118) exercises that separation. Likewise, the [extension test](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/furnishing-extension.test.ts#L170-L225) measures a tall candidate, tries a shorter one and respects an explicit pin. Preserve both behaviors.

### What a director can actually write

The public [wire contract and TypeScript helpers](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/contracts/admission/authoring.ts#L17-L52) distinguish roles, hard constraints, defaults, ranked preferences, local rules and scoped replacements. A trusted [constructive rule](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-program.ts#L4-L68) can match a scope, a role or a direct relation and introduce at most one symbolic role per match. Further matches can continue the chain. A local request rule binds members of a specified relation and derives constraints. It has no slot declaration. This is an important boundary for authors who want to invent a new activity.

Here is a reduced **working** director fragment based on the [local finish test](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/site-composition.test.ts#L294-L321). Merge it into the ordinary `siteDraft` envelope. The inferred support gets the finish. The table keeps the site palette.

```json
{
  "entities": [{ "id": "reading", "type": "site:Work", "reuse": "new" }],
  "rules": [{
    "id": "local:contrast",
    "match": {
      "type": "site:Rest",
      "as": "visitor",
      "within": { "ref": "reading" },
      "via": "site:servedBy"
    },
    "derive": [{
      "id": "colour",
      "op": "site:finish",
      "args": [{ "var": "visitor" }, 0.95, 0.87, 201]
    }]
  }]
}
```

The sketch helper [adds ground, spacing, landscape and palette](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/catalog.ts#L78-L94). Stripping all four and sending only `site:provide.work()` in the same valid 80 m square returned `Unsupported` before placement. Adding just `site:provide.surface()` committed a table and a bench. [Projection requires exactly one ground role](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/planning.ts#L125-L132). Keep that prerequisite visible in raw JSON documentation or derive it through a scoped pack rule when creation is allowed.

## Findings

<a id="r1"></a>
### R1 · A verified cell footprint can leak across a hard world boundary

**Observed with stock assets.** In a flat 9 × 9 survey with 1 m cells, seed 42 and period 0.95, pin a `light` named `beacon` to cell `[8,4]` and constrain its region to that one cell. Exclude `[7,4]` and `[8,3]`. The command committed at revision 1. Cold recovery accepted it. The emitted owner bounds reached **X = 9.1396 m**, beyond the 9 m scope. The renderer centres this survey at zero, so its measured maximum was 4.6396 m against a limit of 4.5 m.

The [stock contract](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/model.ts#L41-L52) includes all external geometry in its dimensions. [Site verification](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/verify.ts#L288-L342) tests a rotated set of reserved cells. The [lamp scale](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/geometry/index.ts#L49-L55) and [arm and cap](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/geometry/joinery.ts#L262-L278) reach `(0.48 + 0.30) × 0.82 = 0.6396 m` from the centre. That exceeds a half-cell. The [geometry stream](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/geometry/stream.ts#L174-L214) records bounds from emitted vertices after the decision.

Moving the lamp to the central cell without the excluded neighbours produced the same excess at both detail levels. With tight centred rectangles, the same scan found approximately 14.90 cm of excess depth for a house and hall at both levels, and 0.99 cm for a room at near detail. The [existing stock matrix](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/assets/site-geometry.test.ts#L24-L34) defaults to 2 m cells in [the loop over all forms](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/assets/site-geometry.test.ts#L91-L101). This is a cross-provider envelope defect. Track it under [P22](../docs/PROJECT_ISSUES.md#p22).

**Repair and regression.** Have each builder supply conservative local extents for its actual parameters and scale. Transform them before accepting an offer. Reject or reposition an overflowing candidate without moving a pin. Independently compare per-owner emitted vertices with hard volumes at minimum and maximum scales, rotations, styles and both detail levels. Include off-centre and world-edge cases. Keep polygon masks under their [documented cell-centre semantics](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/policy.ts#L218-L222).

<a id="r2"></a>
### R2 · A derived interface marker can skip a required check

**Verified at the solver boundary.** [P23](../docs/PROJECT_ISSUES.md#p23) tracks the activation failure. A small catalog used `Desk <: Surface`, one declared `Surface` and exactly one eligible `Desk`. A trusted rule derives `equipped(x)` from `accessibleUse(x)`. The installation declares that `equipped` requires the `Desk` interface. A second rule matches `Desk` with `requestedBy: equipped` and requires `measured(x)`. The first two predicates evaluate true and the measurement evaluates false.

| Hard roots | Expanded requirements, order omitted | Actual logical result |
| --- | --- | --- |
| `accessibleUse(x)` | `accessibleUse, equipped` | `Witness` |
| Same plus the already implied `equipped(x)` | `accessibleUse, equipped, measured` | `Refuted` |

[Seeding](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L203-L224) indexes the additional type required by an authored marker. [Derived insertion](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L395-L416) adds the call without that index update. The [type check](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L425-L446) can then skip the second rule even though the [worklist](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L523-L538) visits the marker. This contradicts the [documented downstream trigger](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/README.md#L42-L46). The probe used the real gateway, closure and `LogicalSession` with controlled evidence. It stops before World publication.

**Repair and regression.** Apply the same required-interface indexing to every supported positive call. Revisit affected matches when an interface becomes known. Preserve all independent supports and charge those visits to the delivery budget. Keep *authored permission to reuse* separate from inferred type knowledge. Both rows must be refuted for false evidence, remain unresolved for unknown evidence and admit the same measured witness for true evidence. Reverse rule order and remove one of two supports.

**Two related controls expose different failure modes.**

- In a separate catalog using the shared conjunction evaluator, replace a hard `equipped(x)` with `and(equipped(x), true)`. Under the rule `equipped → measured` and the same false measurement, the direct form was `Refuted` and the conjunction produced `Witness`. [Seeding only recognizes top-level calls on plain identities](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L183-L197), while [ordinary evaluation descends into arguments](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/evaluation/evaluate.ts#L139-L155). This affects extensions supplying conjunction. Normalize only operators with trusted entailment semantics or report unsupported constructive input. Never lift both sides of a disjunction or the operand of a negation.
- A directed rule required both endpoints to be desks. Each was narrowed from `Surface` by its own hard root. The proof named the edge and the left root only. Removing the **right** root also removed the derived requirement on a full rebuild. The [member test and support record](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L440-L459) drop a necessary justification. Rebuild currently gives the correct disappearance. Include both narrowing dependencies before using these explanations for incremental invalidation.

<a id="r3"></a>
### R3 · A seated workstation can be certified with an unreachable surface

**Measured with a controlled provider substitution.** Using the [real floor fixture](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/floor-fixture.ts#L15-L46), register a `guild:HighWorkSurface` subtype of `interior:WorkSurface` under its own pin. Its provider reuses the joinery geometry with a fixed surface height of 2.20 m. Request that subtype as `desk` and add `layout:seatedUse(desk)`. The host inferred a standard chair, committed and accepted `restoreFurnishing`. Independent reads of `top.mesh` and `seat.mesh` gave world heights 2.20000005 m and 0.46000001 m. The ordinary [built-in table decoder](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/table/parameters.ts#L13-L23) limits its own input to 0.68–0.93 m. The test deliberately installs a different provider with its own parameter contract.

The [semantic predicate](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/semantics.ts#L90-L116) requires observed endpoints, assignment, subtype and overall clearance. [Placement verification](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/layout/verification.ts#L79-L139) checks floor contact, ceiling, horizontal gap, facing and withdrawal space. It never compares the two functional heights. A valid bounding box can therefore satisfy a stronger claim about usability. The [semantic plan](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/docs/SEMANTIC_LAYER_PLAN.md#L645-L651) specifically discusses this dependency.

**Repair and regression.** Transform the [seat pose](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/chair/descriptor.ts#L126-L134) and [top support](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/table/descriptor.ts#L178-L186) through the part hierarchy into a shared frame. Check relative height, reach and clearance against the intended user profile. Require equivalent evidence from substitutes. Missing evidence stays unresolved. Try a compatible alternative when free to choose and refuse an explicitly pinned incompatible pair. Repeat the test after recovery.

<a id="r4"></a>
### R4 · Two legitimate facing exceptions block later reuse

**Reproduced on stock interior assets.** See [P24](../docs/PROJECT_ISSUES.md#p24). Start with one table named `station` and one or two chairs. For each chair require `assigned(station, chair)` and `facesAway(station, chair)`. Recover the journal and issue a new command at revision 1 with a single `existing-only` table bound to `layout:station` and an empty constraint list.

| Reversed chairs | Initial generation | Geometry readback | Exact table rebind |
| --- | --- | --- | --- |
| One | Committed | Correct reversal | Committed, revision unchanged |
| Two | Committed | Both reversals correct | `Unresolved / IncompleteContext` |

The failure also occurred on the live journal, on reasserting both original pairs and on asking for `seatedWork()`. The data survived recovery. [Fresh planning](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/demand.ts#L169-L190) derives pair-specific exceptions, [readback](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/generation.ts#L348-L375) recovers a `reversed` bit and [reuse skips the fresh exception context](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/semantics.ts#L120-L142). The [general fallback](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/predicate-default.ts#L100-L118) admits a leaf losing only one default. [Host classification](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/semantics.ts#L163-L176) hides that distinction.

**Repair and regression.** Recover authorized exceptions by durable directed pair, rule version and scope. Keep physical pose evidence separate from permission to defeat a default. Avoid weakening the solver's fallback globally. Test two exceptions plus a third ordinary chair, renamed request variables, live and recovered journals, and an incompatible new hard orientation. A successful read-only request must retain all identities, poses and the revision.

<a id="r5"></a>
### R5 · Authoring the same obligation can make a valid request unsupported

Start with a fresh table, a chair, `layout:seatedUse(desk)` and `layout:assigned(desk,seat)`. The host commits. Add either `layout:needsAccess(desk,seat)` or `layout:usable(desk,seat)` as a hard root. Both variants returned `Unsupported` at revision 0. The same predicates are [inferred by the pack](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/interior/layout/policy.ts#L80-L98) and [implemented by the host](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/semantics.ts#L109-L119).

The [demand projector](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/demand.ts#L78-L106) splits off assignment and orientation. [Other direct predicates go to the parameter projector](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/demand.ts#L161-L167), whose [decoder](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/parameters.ts#L12-L21) expects a recognized field and a string. An already verifiable relation fails at this earlier boundary.

The same distinction matters for request-local rules. In the site fragment above the following changes were tested independently.

| Change | Observed result |
| --- | --- |
| Omit the guard or use literal `true` | Bench hue 201, table hue 32 |
| Use literal `false` | Both retain hue 32 |
| Guard on `site:servedBy(reading, visitor)`, the relation just matched | `IncompleteContext`, zero placement calls |
| Reverse that guard | Also `IncompleteContext` |
| Derive `site:use.rest(visitor)` in place of the finish | `Unsupported` |
| Submit a soft finish preference on the work role | `Unsupported` |

[Site projection](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/planning.ts#L67-L111) has a membership reader, an empty operation evaluator and a fixed effect list. [Unknown operations](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/evaluation/evaluate.ts#L151-L155) leave [pending guards](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/rules.ts#L178-L195). The [furnishing parameter adapter](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/parameters.ts#L76-L96) also rejects guards on this path. A client inspecting only the broad input schema cannot tell which of those predicates will work in a particular installation.

**Repair and regression.** Keep every admitted hard root in a final verification set. Let the host extract only the parameters or dependencies it needs to construct a candidate. Expose which predicates are usable in roots, guards and effects. Evaluate provisional membership within the current branch and verify actual service independently before publication. Positive and reversed guards need distinct outcomes on a complete relation. Missing observations must stay unknown. Compare each implied requirement with its explicit duplicate and preserve both origins.

<a id="r6"></a>
### R6 · A feasible owner or seat can fall outside the search

**A choice between owners.** On a flat 20 × 20 site, seed 49203, 1 m cells, pin two concrete tables at `[0,0]` and `[7,7]`. Add `site:provide.work()`.

| Further restriction | Result |
| --- | --- |
| Let the planner pick | `Unsupported` |
| `site:use.work(edge)` | `SearchExhausted` |
| `site:use.work(centre)` | Committed, both pins intact, one bench serving the centre |

[Slot coverage](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L327-L351) deliberately raises `AmbiguousSlot` for multiple idle candidates. The [host mapper](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/planning/goals.ts#L43-L53) reduces it to `Unsupported`. The [stock test](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/site-composition.test.ts#L824-L841) explicitly expects this conservative behavior. An existential request permits any valid witness. The planner can preserve both pins and try either owner before giving up. A request for an identified owner must still bind exactly that owner.

**A choice between using supplied stock and creating more.** Pin a table at `[7,7]` and a bench at `[7,8]` and ask for work. The site commits a second bench. Add `servedBy(desk,spare)` and the original pair suffices. The [site policy](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/policy.ts#L94-L105) requests a fresh slot unless an explicit edge covers it. This follows the installed reuse policy. Any broader choice must still keep distinct named objects separate.

The furnishing path exposes the same cost even with a `bind-compatible` slot. One declared desk plus seven declared chairs reaches [capacity eight](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/catalog.ts#L29-L45). Asking for `seatedUse(desk)` alone returned `BudgetExceeded`. Adding `assigned(desk,seat0)` committed all eight. [Slot creation](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/rules/constructive-goals.ts#L462-L479) happens before [fresh binding domains](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/semantics.ts#L120-L137), which are restricted to the same role name.

**Repair and regression.** Represent the unsatisfied slot as a bounded choice over authorized provisional roles, retained identities and fresh candidates. Respect explicit new-only, ownership, capacity, separation and directed relations. Charge new-object capacity when a choice actually requires a new object. Reorder and rename the fixtures, reverse the order of the feasible and infeasible tables, deny creation, and test two independently reserved seats. Distinguish identity ambiguity from absent provider, exhausted budget and lack of measured evidence.

<a id="r7"></a>
### R7 · Completing a draft and extending a committed world are different operations

**Known migration boundary.** A single site request can contain a sparse field and an object pin. A boat may even [require water in an unpainted cell](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/solve.ts#L93-L106) and [prepare it in a provisional branch](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/solve.ts#L289-L303). A hard dry mark blocks this. This is a good working instance of the director's model.

Reissuing the one-workstation site draft with a new command ID on the same journal returned `IncompleteContext`. A new chair assigned to an existing, pinned table in the furnishing host returned `Unsupported`. The issue is visible at several layers.

- [Site projection](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/planning.ts#L125-L162) requires a square at the origin and fixed vertical limits. [The survey](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/survey.ts#L28-L55) accepts 5–48 cells per side and 1–10 m spacing. [Role projection](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/planning.ts#L252-L266) excludes World references, existing-only roles, subjects and designs.
- [Site solving](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/generation.ts#L276-L281) starts at revision zero. [Recovery](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/generation.ts#L151-L166) expects revision one. The [player](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/player/capabilities/site.ts#L103-L141) generates on a fresh journal or opens retained evidence.
- [Floor planning](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/planning.ts#L32-L69) selects a whole-request fresh or reuse path. [Execution](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/generation.ts#L150-L178) enforces revision 0 or 1 respectively. [Fresh offers](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/furnishing/demand.ts#L129-L141) exclude existing-only roles and World references.

**Repair and regression.** Start with one bounded use case. Commit an idle table. On a new command, retain its exact owner and transform, authorize a single new chair and require seated use at that table. Recheck occupied space and approach against the pinned revision. Publish only the new bindings and edge atomically. Recover the resulting revision and redeliver the command. Then deny creation or change the revision during placement and assert no new writes. This exercises the real gap without authorizing relocation of a committed object.

<a id="r8"></a>
### R8 · A certified pedestrian connection blocks the actual walker

**Reproduced through cold recovery and Havok.** The [published meaning of `site:connect`](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/policy.ts#L222-L225) promises a continuous walkable pedestrian path. On an 11 × 11 site with 1 m cells, seed 42 and 1 m relief, set water across columns 4–6. Forbid roads everywhere except row 5, columns 2–8. Place lamps at `[1,5]` and `[9,5]` and connect them. Pin all dry heights to the same value. Use period 0.23, richness 0.55 and hue 32.

Every row below committed and passed `verifySite`. For each run the probe reconstructed the journal, built the actual surfaces, installed native ground, reset the controller at centred X = −3 m, Z = 0 and advanced east for up to 57 steps of 0.105 m.

| Bank height | Travel before stopping or reaching the target | Controller result |
| --- | ---: | --- |
| 0 m | 5.985 m | Moved to the opposite side |
| 0.24 m | 1.470 m | Blocked, transition |
| 0.32 m | 1.155 m | Blocked, grade |
| 0.40, 0.48 and 0.50 m | 1.155 m each | Blocked, grade |

[Verification](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/verify.ts#L269-L279) compares adjacent cell-centre elevations. The [0.12 m deck and 0.4 grade limit](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/model.ts#L129-L136) admit a 0.20 m change over a metre in the 0.32 m case. The [dry hub](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/geometry/landscape.ts#L158-L171) and [actual ramp](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/geometry/landscape.ts#L243-L264) compress the transition into the last 0.253 m. The [walker](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/rendering/site/native-ground.ts#L17-L25) checks the realized surface with a maximum grade of 0.58. This straight traversal directly tests the promised corridor. It does not prove that every possible off-axis path is blocked.

**Repair and regression.** Share the actual cross-section, transitions and clearance limits between planning and construction. Check the worst local grade, steps, headroom and swept pedestrian envelope. Feed a failed approach back to routing or reject it when the heights are hard. Extend the [existing traversal suite](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/settlement/site-exploration.test.ts#L197-L249) with these pinned heights in both directions. Keep independent native traversal as the test oracle. This quantifies the [known pinned-height risk](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/docs/PROJECT_ISSUES.md#L864-L867).

<a id="r9"></a>
### R9 · Bridge search discards a feasible orientation too early

**A different failure, before publication.** On a 5 × 5 site, seed 42, 1 m cells, 1 m relief and no roles, paint water and road at `[2,2]`. Paint height 1 at `[1,2]` and height 0 at `[2,1]` and `[2,3]`. The result was `SearchExhausted`. Add only `road = 0` at `[1,2]`. The host now commits a north–south bridge. **The new plan passes `verifySite(originalRequest, newPlan)`.** This comparison uses the captured original specialist request.

[The bearing loop](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/roads.ts#L113-L146) checks the horizontal axis first and replaces it only for a strictly shorter path. Equal-length alternatives are discarded before the [grade check](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/roads.ts#L190-L197). The [six outer terrain attempts](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/solve.ts#L428-L447) can repeat the same choice with fixed banks. `SearchExhausted` is an honest response to incomplete search. It also reveals a cheap missed alternative.

**Repair and regression.** Filter impossible locked endpoints, then retain the other bearing until grading succeeds or the shared work budget runs out. Rotate and mirror the grid. Remove the extra prohibition and verify both the chosen span and the absence of leftover road cells from discarded choices.

<a id="r10"></a>
### R10 · An idle rock requires a clear entrance

**A policy restriction.** Pin one rock at `[2,2]` on a flat, dry 5 × 5 site. Exclude its four cardinal neighbours and request no access. The public host returned `SearchExhausted`. Passing the same captured subproblem directly to `solveSite` with only `entrance: false` produced a witness. The second run is an isolated control. The stock host exposes no such override.

[The stock factory](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/policy.ts#L20-L58) sets `entrance: true` for every form, including trees and rocks. [Candidate generation](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/solve.ts#L127-L142) demands a clear dry neighbour and [realization](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/solve.ts#L309-L322) clears its cover. A universal convenience assumption becomes an extra demand on every unpainted patch. The same factory derives water support from `form === "boat"`.

**Repair and regression.** Declare intrinsic support and real access ports on the provider. Require a clear approach when the active use, connection or physical entrance needs one. Check the isolated rock, a reachable feature with an explicit connection, and a building that intrinsically requires an entrance. Adding a second floating provider should require only its own support declaration and implementation.

<a id="r11"></a>
### R11 · Catalog discovery ends before an independent provider reaches the player

A trusted list of installed code and an exact catalog lock are useful safety and replay boundaries. The extension question is whether one installation can add a compatible provider once and have every consumer discover the same pinned implementation.

| Boundary | Current behavior and source |
| --- | --- |
| Command dispatch | The [player table](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/player/capabilities/registry.ts#L7-L35) lists elevation, subtractive ground, furnishing and site. [The layout registry](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/generation/execution/installed-layouts.ts#L51-L70) rejects duplicate locks and [opens one coordinator](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/generation/execution/installed-layouts.ts#L132-L154) per recipient. A catalog can cover many domains. These separate installations do not automatically share candidates. |
| Generic discovery | [Provider discovery](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/solving/provider-alternatives.ts#L39-L64) enumerates typed outputs, provider IDs and digests. [Joint trials](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/packages/solver/solving/provider-alternatives.ts#L141-L179) can reject an assignment and try another. These are worth preserving. |
| Site selection | [Installation](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/catalog.ts#L36-L55) loads one manifest. [Projection](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/planning.ts#L252-L279) looks each offer up in `siteStock` by a reconstructed provider ID and type. A compatible independent row absent from stock fails `ensure(stock)`. [Binding](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/generation.ts#L71-L94) reconstructs the builder and package from the built-in form. [Rendering](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/geometry/index.ts#L39-L79) uses a closed form map. This is a static extension-path finding. |
| Furnishing extension | [The test fixture](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/tests/integration/generation/floor-fixture.ts#L20-L29) accepts extra executable links. The [player](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/player/capabilities/furnishing.ts#L14-L28) opens built-in editions. The [worker linker](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/assets/committed/worker-asset-registry.ts#L45-L81) registers selected interior and courier factories. Calling it with the same verified catalog as R3 and opening `guild:highTop` produced `Provider code is unavailable at its pinned manifest`. |

The [new gallery worker](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/gallery/gallery.worker.ts#L7-L12) discovers installed preview modules with a build-time glob. The [gallery contract](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/client/gallery/README.md#L18-L24) intentionally keeps examples outside World registration. A model appearing in the gallery therefore says nothing about whether a World request can select it.

Separate **domain knowledge** from **application coupling**. The [four service dependencies](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/policy.ts#L106-L128) are reasonable pack policy. A particular table algorithm or a licensed, vetted executable is also reasonable. The growth problem is having the application know every stock entry, reconstruct its identity, and maintain a second execution list. In the current site path even a [service reach of five cells](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/planning.ts#L136-L144) is repeated in [recovery](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/generation.ts#L182-L205). Its physical meaning varies from 5 to 50 m across supported scales. [Work/rest has another, metric contact check](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/asset-packs/settlement/site/contact.ts#L48-L79). Do not assume every service has that extra evidence.

**Repair and regression.** Supply the host and worker with one trusted, versioned installation that links output, physical envelope, ports, executable and reader. Carry the selected provider and digest through binding. Keep dispatch under host authority. Install an independently authored compatible provider, reject it first on a measured incompatibility, accept a fallback, pin it explicitly in a separate case and restore its exact recipe in the player. A missing executable must fail explicitly. No edits to unrelated stock or solver code should be needed.

## What to fix first

1. **Stop accepting unsupported claims.** Put the two R2 equivalence checks and the R1, R3 and R8 physical controls into regression tests. Preserve the existing atomic publication boundary. A safe refusal is preferable while the matching proof is unavailable.
2. **Make equivalent requests behave consistently.** Fix R4 and R5. Preserve scoped exceptions, expose supported predicates and retain the original constraint and rule IDs in refusals. Include the actual reason for an ambiguous role alongside the public outcome.
3. **Search the remaining choices.** For R6 and R9, branch only where the choice changes satisfiability. Charge alternatives to the same budget. Remove the implicit entrance in R10 where neither use nor construction requires one.
4. **Demonstrate incremental completion and independent installation.** Deliver the R7 table-then-chair case and R11 provider substitution through normal player entry and recovery before adding another scene-specific composition path.

### What if the input changes?

The invariant is that each accepted requirement keeps its meaning across authoring, inference, provider selection, geometry, publication and readback. Two materially different applications are a scoped workspace and a pedestrian crossing. Turning an unrelated chair away must preserve access. A missing traversable approach must prevent a claim of pedestrian connectivity. A compatible extension changes the candidate set while the original hard roots, grants and catalog checks remain authoritative.

| [Acceptance gate](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/docs/GOAL_DRIVEN_GENERATION_PLAN.md#L73-L84) | Evidence already present | Remaining counterexample or missing proof |
| --- | --- | --- |
| GD01 · closure | Two-stage creation on floor and access | R2, R5 and complete support provenance |
| GD02 · substitution | Independent headless floor extension and a pinned negative | R3, R11 and real worker readback |
| GD03 · composition | Directed service links, painted sites, multiple roles | R4, R6, R7 and nested occupied scopes |
| GD04 · alternatives | Geometric offer rejection and retry | R1, R8, R9 and feedback from actual geometry |
| GD05 · bounded work | [Cumulative expansion](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/planning/goals.ts#L26-L43) and [32 site trials](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/apps/world-host/site/generation.ts#L296-L324) | Confirm limits across new role choices, reactivation, cancellation and retries. Compare small cases with exhaustive search. |
| GD06 · architecture | [Migration inventory](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/docs/GOAL_DRIVEN_MIGRATION.md#L29-L43) separates historical adapters from active player paths | R10, R11 and a production extension with no scene recognizer |

A general fix should preserve the useful local autonomy already visible in water preparation and furniture placement. Let pack rules supply obligations, the solver keep admissible alternatives open, and specialists return measured evidence. The current Rule, Constraint and Entity model can support this direction.

## Reproducing the findings

The review used three independent `gpt-6.2-astra` agents at maximum reasoning effort for solver semantics, site composition and furnishing. The lead review followed public input and publication, reran the agents' counterexamples locally and compared controls. The initial [`8b5543df`](https://github.com/Fleynaro/Scenurgy/commit/8b5543df0c93a603b22e2bd6b01517fcd8091c8a) passed 952 stock Vitest checks. After the gallery landed we inspected its changes and repeated the build, stock tests, counterexamples and physical probes on the revision linked at the top.

### Local evidence

| Work on the reviewed source | Result |
| --- | --- |
| Node 22.16.0, `npm run build` | TypeScript and Vite build passed. Vite reported a chunk above the 500 kB warning threshold. |
| `npx vitest run --maxWorkers=4 --minWorkers=1` | 990 passed in 175 files across the configured unit, integration and property suites. Temporary probes were excluded with the additional flag <code>--exclude '**/review-*.test.ts'</code>. |
| Separate exploratory runs | 25 temporary Vitest cases exercised the solver, floor and site paths. Some recorded outcomes for comparison. Their completion means a reproduction ran, including cases that demonstrate a defect. They are excluded from the stock count. |
| Direct site measurements | Checked cold readback, actual per-owner bounds, the alternative bridge against the weaker request, and six bank heights with Babylon NullEngine and the Havok WASM backend. |
| Production Chromium | 25 of 25 selected player cases passed with the headless gamepad workaround below, using two workers. |

The initial stock browser run at `8b5543df` closed the browser in 22 of 25 selected cases. Three passed. Following the [documented headless workaround](https://github.com/Fleynaro/Scenurgy/blob/6c23f342b7a384dee5f0c04c7c713272a821ba38/docs/GOAL_DRIVEN_MIGRATION.md#L70-L74), a temporary context initialization script disabled `navigator.getGamepads` and installation of the two gamepad event listeners. All 25 passed on that revision under this workaround. No tracked runtime, test expectation or browser config was altered. The selected files were `furnishing.spec.ts`, `player-examples.spec.ts`, `player-requirements.spec.ts`, `player-roles.spec.ts` and `site-editor.spec.ts`. This review does not establish unmodified Chromium, gamepad, full browser-suite, visual or physical-phone acceptance.

### Runnable probes

The following three self-contained examples use the checked-in packages, in-memory journals and installed test dependencies. They print actual observations, including the incorrect behavior at this revision. They can serve as starting points for regression assertions. In a disposable checkout of the reviewed revision, install locked dependencies with `npm ci`. Save each expanded block under its indicated filename in the repository root and run it there.

```sh
npx vite-node --config vitest.config.ts review-replay.mjs
npx vite-node --config vitest.config.ts review-closure.mjs
npx vite-node --config vitest.config.ts review-floor.mjs
```


<details>
<summary>R1, R8 and R9 · Stock bounds, native traversal and a missed bearing · review-replay.mjs</summary>

```js
import { readSiteSurfaces } from "./apps/client/rendering/site/physical-surfaces"
import { installSiteGround, siteWalker } from "./apps/client/rendering/site/native-ground"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import HavokPhysics from "@babylonjs/havok"
import { NullEngine } from "@babylonjs/core/Engines/nullEngine"
import { Vector3 } from "@babylonjs/core/Maths/math.vector"
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin"
import "@babylonjs/core/Physics/v2/physicsEngineComponent"
import { Scene } from "@babylonjs/core/scene"
import { canonicalJson, parseDurableId, parseWorldSeed } from "./packages/contracts/index.ts"
import { installedSite, siteDraft, siteGeneration, restoreSite } from "./apps/world-host/site/index.ts"
import { buildSiteGeometry, verifySite, solveSite } from "./asset-packs/settlement/index.ts"
import { WorldJournal } from "./packages/world/index.ts"
const style = { period: 0.95, richness: 0.5, hue: 40 }
const root = {
  world: parseDurableId("review:site", ""),
  timeline: parseDurableId("review:root", ""),
  seed: parseWorldSeed(42),
  catalog: (await installedSite()).metadata.lock,
  writerEpoch: 1,
  nextSequence: 1,
  revision: 0,
}
const defaults = {
  style,
  cellSize: 1,
  size: 9,
  items: [],
  samples: [],
  links: [],
  relief: 0,
  vegetation: 0,
  rivers: 0,
  lakes: 0,
}
async function generate(sketch) {
  const journal = new WorldJournal(root)
  const draft = siteDraft(root, { ...defaults, ...sketch })
  let observed
  const operation = async (request, signal) => {
    observed = request
    return solveSite(request, { signal })
  }
  const result = await (
    await siteGeneration(journal, operation)
  ).handle(canonicalJson(draft), new AbortController().signal)
  if (result.kind !== "Committed") return { result, request: observed }
  const stored = await restoreSite(
    WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())),
  )
  return { result, ...stored }
}

async function nativeScene() {
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  )
  const backend = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer }),
    engine = new NullEngine(),
    scene = new Scene(engine)
  scene.useRightHandedSystem = true
  if (!scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, backend))) throw Error("No physics")
  return { engine, scene }
}
// R1. Physical bounds in the centred render frame.
const mark = (at, layer, value = 1) => ({ at, layer, value })
const edge = await generate({
  items: [{ id: "beacon", form: "light", pin: [8, 4], region: [8, 4, 8, 4] }],
  samples: [mark([7, 4], "exclude"), mark([8, 3], "exclude")],
})
for (const detail of ["near", "far"]) {
  const bounds = buildSiteGeometry(edge.plan, detail).owners[0].bounds
  console.log("R1", detail, edge.result.kind, verifySite(edge.request, edge.plan), bounds.max[0] + 4.5)
}

// R9. Cross-check a stronger solution against the original specialist request.
const crossing = {
  size: 5,
  relief: 1,
  samples: [
    mark([2, 2], "water"),
    mark([2, 2], "road"),
    mark([1, 2], "height"),
    mark([2, 1], "height", 0),
    mark([2, 3], "height", 0),
  ],
}
const original = await generate(crossing)
const forced = await generate({ ...crossing, samples: [...crossing.samples, mark([1, 2], "road", 0)] })
console.log("R9", original.result.reason, forced.result.kind, verifySite(original.request, forced.plan))

// R8. Advance the shipped controller over the retained connection.
for (const bank of [0, 0.24, 0.32, 0.4, 0.48, 0.5]) {
  const samples = []
  for (let x = 0; x < 11; x++)
    for (let z = 0; z < 11; z++) {
      if (x >= 4 && x <= 6) samples.push({ at: [x, z], layer: "water", value: 1 })
      if (z !== 5 || x < 2 || x > 8) samples.push({ at: [x, z], layer: "road", value: 0 })
      if (x <= 3 || x >= 7) samples.push({ at: [x, z], layer: "height", value: bank })
    }
  const { result, plan, request } = await generate({
    size: 11,
    cellSize: 1,
    style: { period: 0.23, richness: 0.55, hue: 32 },
    relief: 1,
    samples,
    items: [
      { id: "start", form: "lamp", pin: [1, 5] },
      { id: "end", form: "lamp", pin: [9, 5] },
    ],
    links: [{ from: "start", to: "end", kind: "connect", distance: 1 }],
  })
  if (!plan) {
    console.log("No plan", bank, result.kind, result.reason)
    continue
  }
  const life = new AbortController(),
    surfaces = await readSiteSurfaces(buildSiteGeometry(plan), plan, life.signal),
    { scene, engine } = await nativeScene()
  const ground = await installSiteGround(scene, plan, surfaces, life.signal)
  if (!ground) throw Error("Missing ground")
  try {
    const begin = ground.controller.reset(ground.current(), [-3, bank + 1.15, 0])
    let end = begin,
      moved = 0
    for (let i = 0; i < Math.round(6 / siteWalker.stepMetres); i++) {
      ground.advance()
      end = ground.controller.step(ground.current(), [1, 0])
      if (end.kind !== "Moved") break
      moved++
    }
    console.log(
      "cross hard banks",
      JSON.stringify({
        bank,
        published: result.kind,
        verify: verifySite(request, plan),
        start: begin.kind,
        travel: moved * siteWalker.stepMetres,
        end: end.kind,
        reason: end.reason,
        centre: ground.controller.snapshot()?.centre,
      }),
    )
  } finally {
    ground.dispose()
    scene.dispose()
    engine.dispose()
  }
}
```

</details>

<details>
<summary>R2 · Derived versus explicit interface narrowing · review-closure.mjs</summary>

```js
import { author, Catalog, GenerationGateway, parseDurableId, parseWorldSeed } from "@scenurgy/contracts"
import { expandConstructiveGoals, LogicalSession, known, unknown } from "@scenurgy/solver"
import { WorldJournal } from "@scenurgy/world"
const v = (name) => parseDurableId(name, "")
const root = { id: "place", type: "spec:Desk", reuse: "new" }
const eq = (id) => author.require(id, "spec:equipped", author.ref("place"))
const other = author.require("start", "spec:accessibleUse", author.ref("place"))
const terms = (ir) =>
  ir.constraints.flatMap((c) => (c.expression.kind === "call" ? [[c.expression.op]] : []))
async function fixture(programs) {
  const symbols = [
    { id: "spec:setting", kind: "setting", label: "Fixture" },
    ...["Surface", "Desk"].map((type) => ({
      id: "spec:" + type,
      kind: "type",
      label: type,
      ...(type === "Desk" && { parents: ["spec:Surface"] }),
    })),
    ...["equipped", "accessibleUse", "measured"].map((op) => ({
      id: "spec:" + op,
      kind: "operation",
      label: op,
      signature: { args: [{ kind: "entity" }], result: { kind: "boolean" } },
    })),
    ...[...new Set(programs.map((r) => r.id))].map((id) => ({
      id,
      kind: "rule",
      label: id,
      effects: [{ id: "construct", strength: "invariant", replaceable: false }],
    })),
  ]
  const pin = { namespace: "spec", version: "1.0.0", digest: "a".repeat(64) }
  const catalog = await Catalog.open([pin], [{ ...pin, symbols }])
  const world = v("world"),
    timeline = v("timeline"),
    seed = parseWorldSeed("3", "")
  const journal = new WorldJournal({
    world,
    timeline,
    catalog: catalog.lock,
    seed,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  })
  const context = { setting: "spec:setting", continuity: v("story") },
    scope = { frame: v("room"), min: [0, 0, 0], max: [5, 5, 4] }
  const gateway = new GenerationGateway(catalog, {
    world,
    timeline,
    seed,
    catalogId: catalog.lock,
    context,
    scope,
    allowPartial: false,
  })
  async function admit(entities, constraints) {
    const draft = {
      schemaVersion: 1,
      op: "World.Generate",
      commandId: "goal:example",
      world,
      timeline,
      catalog: catalog.lock,
      context,
      scope: { ...scope, unit: "m" },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities,
      constraints,
    }
    const result = await gateway.admitDraft(draft)
    if (result.kind !== "Admitted") throw Error("Admission expected")
    return result.ir
  }
  return { catalog, admit, journal }
}
function expanded(result) {
  if (result.kind !== "Expanded") throw Error(result.reason)
  return result
}
{
  const lift = {
    id: "spec:lift",
    match: { kind: "role", type: "spec:Surface", operation: "spec:accessibleUse" },
    require: [{ operation: "spec:equipped", args: ["owner"] }],
  }
  const follow = {
    id: "spec:follow",
    match: { kind: "role", type: "spec:Desk", requestedBy: "spec:equipped" },
    require: [{ operation: "spec:measured", args: ["owner"] }],
  }
  const program = [lift, follow]
  const { catalog, admit, journal } = await fixture(program)
  const evaluate = async (explicit) => {
    const ir = await admit([{ ...root, type: "spec:Surface" }], explicit ? [other, eq("use")] : [other])
    const closure = expanded(
      expandConstructiveGoals(ir, catalog, program, {
        genesisTypes: ["spec:Desk"],
        requiredInterfaces: new Map([["spec:equipped", "spec:Desk"]]),
      }),
    )
    const { head, view } = journal.snapshot()
    const operations = new Map([
      ["spec:accessibleUse", () => known(true)],
      ["spec:equipped", () => known(true)],
      ["spec:measured", () => known(false)],
    ])
    const check = new LogicalSession(
      closure.ir,
      head,
      view,
      catalog,
      [
        {
          role: "place",
          existing: [],
          existingComplete: true,
          fresh: [{ id: v("fresh:desk"), types: ["spec:Desk"] }],
          freshComplete: true,
        },
      ],
      {
        catalogRules: { catalog: catalog.lock, programs: [], complete: true, constructive: closure },
        operations,
        environment: (roles) => ({
          roles,
          shapes: {},
          read: () => unknown("Unobserved"),
          members: () => ({ members: [], complete: false }),
        }),
      },
    ).step(128)
    return { terms: terms(closure.ir).map((row) => row[0]), status: check.kind }
  }
  const authored = await evaluate(true)
  const derived = await evaluate(false)
  console.info("REV-CLOSURE", { authored, derived })
}
```

</details>

<details>
<summary>R3, R4 and R11 · Height evidence, cold reuse and worker linking · review-floor.mjs</summary>

```js
import { author, parseSymbol } from "@scenurgy/contracts"
import { linkAssetProvider, sealAssetRecipe } from "@scenurgy/asset-sdk"
import { floorPolicy as p, JoineryTableProvider, decodeTableParameters } from "@scenurgy/interior-pack"
import {
  extendFurnishing,
  furnishingGeneration,
  installedFurnishing,
  floorContext,
  restoreFurnishing,
} from "@scenurgy/world-host/furnishing"
import { floorFixture } from "./tests/integration/generation/floor-fixture"
import { linkWorkerAssetRegistry } from "./apps/client/assets/committed/worker-asset-registry"
import { WorldJournal } from "@scenurgy/world"
import { AssetRegistry } from "@scenurgy/asset-runtime"
import { linkInteriorChair, linkInteriorTable } from "@scenurgy/interior-pack"

const stop = new AbortController().signal
const row = (id, type, reuse = "new") => ({ id, type, reuse })
const pair = (id, op, left, right) => author.require(id, op, author.ref(left), author.ref(right))
{
  const original = await installedFurnishing()
  const type = "guild:HighWorkSurface"
  const provider = parseSymbol("guild:highTop", "")
  const edition = await extendFurnishing([
    {
      namespace: "guild",
      version: "1.0.0",
      schemaVersion: 1,
      dependencies: [original.pin],
      symbols: [
        { id: type, label: "Elevated display worktop", kind: "type", parents: [p.surface] },
        { id: provider, label: "Tall worktop builder", kind: "provider", outputs: [type] },
      ],
    },
  ])
  const pin = edition.metadata.packPin("guild")
  const link = linkAssetProvider({
    pin,
    id: provider,
    params: () => ({ ...decodeTableParameters({}), surfaceHeight: 2.2 }),
    prepared: (recipe) => recipe,
    create: () => {
      const source = new JoineryTableProvider(pin.digest)
      return {
        async prepare(job, control) {
          const out = await source.prepare(job, control)
          if (out.kind !== "Witness") return out
          const { digest, ...rest } = out.value
          return { kind: "Witness", value: await sealAssetRecipe({ ...rest, provider }) }
        },
        build: source.build.bind(source),
      }
    },
  })
  const fixture = await floorFixture(edition, [link])
  const { journal, base } = fixture
  const triangleHeights = new Map()
  const measurementRegistry = new AssetRegistry(edition.metadata, [
    linkInteriorChair(edition.pin),
    linkInteriorTable(edition.pin),
    link,
  ])
  const operations = {
    ...fixture.operations,
    measure: async (job, signal) => {
      const result = await fixture.operations.measure(job, signal)
      if (result.kind === "Witness") {
        const instance = measurementRegistry.open(job.type, job.provider, floorContext)
        const built = await instance.build(
          {
            level: 0,
            prepared: result.recipe,
            token: job.operation.token,
            budget: job.operation.budget,
          },
          { signal },
        )
        if (built.kind === "Witness") {
          const key = job.type === type ? "top" : "seat"
          const actual = built.value.geometry.find((batch) => batch.id === key + ".mesh")
          if (actual) {
            let ymax = -Infinity
            for (let i = 1; i < actual.positions.length; i += 3)
              ymax = Math.max(ymax, actual.positions[i])
            triangleHeights.set(key, ymax + job.placement.pose.position[1])
          }
        }
      }
      return result
    },
  }
  const host = await furnishingGeneration(journal, operations, { edition })
  const goal = author.require("needSeat", p.seatedUse, author.ref("desk"))
  const result = await host.handle({ ...base, entities: [row("desk", type)], constraints: [goal] }, stop)

  if (result.kind !== "Committed") throw Error("High surface was refused")
  await restoreFurnishing(journal, operations, stop, edition)
  console.log("R3", Object.fromEntries(triangleHeights))
  const worker = await linkWorkerAssetRegistry(edition.metadata, stop)
  try {
    worker.open(type, provider, floorContext)
  } catch (error) {
    console.log("R11", error.message)
  }
}
for (const n of [1, 2]) {
  const { base, journal, operations, genesis } = await floorFixture()
  const host = await furnishingGeneration(journal, operations)
  const seats = ["left", "right"].slice(0, n)
  const entities = [row("station", p.station), ...seats.map((id) => row(id, p.member))]
  const constraints = seats.flatMap((id) => [
    pair("assign." + id, p.assigned, "station", id),
    pair("turn." + id, p.away, "station", id),
  ])
  const first = await host.handle({ ...base, entities, constraints }, stop)
  if (first.kind !== "Committed") throw Error("Initial layout failed")
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()))
  const restored = await restoreFurnishing(cold, operations, stop)
  const reopened = await furnishingGeneration(cold, operations)
  const second = await reopened.handle(
    {
      ...base,
      commandId: "probe:cold",
      expectedRevision: 1,
      entities: [{ ...row("surface", p.station, "existing-only"), worldRef: "layout:station" }],
      constraints: [],
    },
    stop,
  )
  console.log("R4", restored.filter((r) => r.reversed).length, second.kind, second.reason)
}
```

</details>
