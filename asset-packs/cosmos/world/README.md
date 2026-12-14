# One astronomical World birth

[Cosmos](../README.md) · [Space layout and examples](../system/README.md) · [World journal](../../../packages/world/README.md) · [Integration checks](../../../tests/integration/generation/cosmos-world.test.ts)

This installation handles **one static system in one fresh World**. It commits a live aggregate owner and its actual bounded construction in one revision. It does not claim a terrain column, publish an atlas mesh as metre geometry, simulate motion, attach colliders or infer gameplay visibility from a glow texture.

## Use the installed route

The metadata-only entry point is **@scenurgy/cosmos-pack/world/input**. Install the lock from **await cosmosWorld()** when allocating the root. Use **cosmosDraft(head, decodeSpaceLayout(text), commandId)** for the public command. Review with the ordinary GenerationGateway under **cosmosAuthority(head)**, then **readCosmosLayout(ir)** for the single supported operation. It requires expectedRevision 0, one new role, one hard canonical layout and no unhandled rules or additional demands. The World seed is a canonical decimal identity; never coerce it to a JS number.

~~~ts
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { cosmosCapability, restoreCosmos, cosmosPresentation } from "@scenurgy/cosmos-pack/world";

const service = new InstalledLayoutRegistry([await cosmosCapability()]);
const result = await service.handle(journal, reviewedCommand, signal, approvedSnapshot);
if (result.kind !== "Committed") throw Error("No new astronomical system");
const readback = await restoreCosmos(journal, signal);
if (!readback) throw Error("Unverified birth");
const displayOnly = cosmosPresentation(readback.layout);
~~~

Use the original command ID only for retries of the same admitted input. The coordinator retains an unresolved claim's hash; a failed verifier publishes neither events nor a receipt. The original command can be retried. A different arrangement needs a new command and a fresh root. A fork may inspect the inherited system but has no grant to author a new one.

## What is measured

1. Resolve selected installed providers and all field overrides. If the layout omits its 32-bit seed, derive one from the hash of the complete World seed and edition. Preserve the original admitted source separately from the resolved layout. Body IDs address the resulting child seeds.
2. Build the installed bodies independently of the viewer at a fixed **mid** sampling. The worker port receives only one provider key, detached Gallery controls and a cancellation signal. Stars, planets, debris and extended deep-sky structures all use this same path. The sky and guides have no physical asset. The composition budget counts actual streams at provider boundaries; the SDK measurement byte count covers only the body-local position, normal, colour and index buffers, not additional presentation textures. There is no second allocation allowance for the same streams.
3. Each indexed surface is converted to metres **before** adding astronomical translations. The common Asset SDK checks a real sealed child preparation and nonempty emitted geometry, including finite data, winding, normal length, bounds, material partitions and exact parts. Per-body evidence hashes include the measured streams in bounded little-endian chunks, surface ownership and complete resolved control pins. The measured outer radius includes extended effects such as rings. An optional minimum gap compares conservative SI envelopes; it is not a triangle-contact solver.
4. The aggregate AssetConstruction holds double-precision body poses relative to its SI origin and a conservative envelope. Its reference budget is the sum of checked children. GeometryBatch has only one Float32 frame: baking all translations into one batch would erase small features at planetary distances. There is deliberately no synthetic aggregate triangle, empty-mesh validation or inferred collision. Only the aggregate is bound; children are construction parts with separately measured recipe pins, not independent World entities.
5. A LogicalSession evaluates the admitted role and arrangement. GenerationCoordinator's F11 verifier ignores any speculative worker buffers and rebuilds from installed providers, rechecks the hard predicate, all event data and the projected live owner and binding. Only WorldJournal can commit **Entity.Genesis** and **Asset.Bind** with the receipt.

## Historical read

Call **restoreCosmos(journal, signal, optionalMaterializer)** for both live and cold roots. The reader checks the actual birth, paired receipt, inherited timeline and independent command cursor, catalog and package pins, admitted source hash, SI measurements, full event order and current binding. A supplied worker may rematerialize geometry but its results have to reproduce the independently sealed evidence. The reader never calls a generation recipient or writes an ancestor. A changed head during hashing or any missing proof returns no scene. The recovered projection is for inspection only: choosing a different display LOD, sky or distance exponent does not move any SI point.

The focused CPU tests exercise a nonpreset orbital arrangement, a Solar system, cold root and nested fork recovery, rejected partial writes, altered worker geometry, grafts, missing receipts, obsolete fork cursors and stale writer fences. Browser rendering, mobile timings and N-body dynamics are not established by these tests.
