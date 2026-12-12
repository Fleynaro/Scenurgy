import {
  author,
  canonicalJson,
  freezeData,
  GenerationGateway,
  parseDurableId,
} from "@scenurgy/contracts";
import type { GenerationDraft } from "@scenurgy/contracts";
import type { InstalledLayoutRegistry } from "@scenurgy/generation";
import type { PlayerAmendment, PlayerDelivery, ReviewedPlayerRequest } from "@scenurgy/player-sdk";
import {
  siteOwnerLimit,
  siteRoot,
  type SitePlan,
  type SiteRequest,
} from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  siteContext,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists/input";
import type { WorldJournal } from "@scenurgy/world";
import { choices, element, labeled } from "./controls";

/** @param journal - The active player session's root journal at the displayed revision.
 * @param kit - Independently installed local survey catalog.
 * @param source - Committed survey obligations, not the editor's current draft.
 * @param plan - Independently restored parcel poses from the same read lease.
 * @param gateway - The same installed worker recipient that generated this view.
 * @param lifetime - Closing the route also retires any pending admission or display.
 * @returns A one-use occupied-survey amendment for this revision, or no control for unsupported scopes.
 * The UI chooses only an existing access point, one new catalog type and an optional
 * pin. The installed layout still owns closure, placement, routing and verification. */
export function siteAddition(
  journal: WorldJournal,
  kit: SiteInstallation,
  source: SiteRequest,
  plan: SitePlan,
  gateway: InstalledLayoutRegistry,
  lifetime: AbortSignal,
): PlayerAmendment | undefined {
  const base = journal.snapshot(),
    { head, view } = base;
  if (
    head.parent ||
    head.revision === 0 ||
    head.catalog !== kit.metadata.lock ||
    source.frontages ||
    source.crossings ||
    plan.tributary ||
    kit.promenades ||
    kit.strata ||
    kit.packedFloors ||
    plan.placed.length >= siteOwnerLimit
  )
    return;
  const [ground, other] = view.byType(siteRoot, undefined, 2);
  if (!ground || other || ground.status !== "live" || !view.asset(ground.id)) return;
  const targets = new Map<string, string>(),
    offers = new Map<string, string>();
  for (const placement of plan.placed) {
    if (!placement.entrance || placement.bay || placement.support !== "land") continue;
    const id = parseDurableId("site:" + placement.id, ""),
      binding = view.asset(id);
    if (binding?.recipe.outputType && view.entity(id)?.status === "live")
      targets.set(id, binding.recipe.outputType);
  }
  for (const row of kit.stock.rows) {
    if (row.entrance && !row.water && !row.groundJoint)
      offers.set(row.type, kit.metadata.resolve(row.type, "type", siteContext, "/addition").label);
  }
  if (!targets.size || !offers.size) return;
  const { size, cellSize } = plan,
    side = size * cellSize;
  const admission = new GenerationGateway(kit.metadata, siteAuthority(head));
  let generation = 0,
    consumed = false,
    issued: ReviewedPlayerRequest | undefined;
  const live = () => !lifetime.aborted && journal.head() === head && journal.read() === view;

  /** @param approved - The exact normalized receipt identity and original bytes.
   * @param signal - A single attempt; the UI has no terminal cancellation grant.
   * @returns A single-use retry only before commitment. A lost reply after commit
   * must instead observe the writer's receipt and resume projection only. */
  async function deliver(
    approved: ReviewedPlayerRequest,
    signal: AbortSignal,
  ): Promise<PlayerDelivery> {
    const ir = approved.ir;
    if (!ir || !live()) return { kind: "Stale" };
    let reason: string;
    try {
      const reply = await gateway.handle(
        journal,
        approved.command,
        AbortSignal.any([lifetime, signal]),
        { ...base, hash: approved.hash },
      );
      reason = reply.kind === "Unresolved" ? reply.reason : reply.kind;
    } catch {
      reason = signal.aborted ? "Stopped" : "Delivery failed";
    }
    const receipt = journal.receipt(ir.commandId);
    if (!receipt) {
      if (!live()) return { kind: "Stale" };
      let available = true;
      return {
        kind: "Unresolved",
        reason,
        retry(next) {
          if (!available) throw Error("Retry already consumed");
          available = false;
          return deliver(approved, next);
        },
      };
    }
    const bound = journal.snapshot();
    if (
      receipt.kind !== "Committed" ||
      receipt.outcome.hash !== approved.hash ||
      receipt.outcome.revision !== head.revision + 1 ||
      receipt.outcome.revision !== bound.head.revision ||
      receipt.cursor !== bound.head.commandCursor ||
      receipt.writerEpoch !== head.writerEpoch ||
      bound.head.writerEpoch !== head.writerEpoch ||
      bound.head.catalog !== head.catalog ||
      receipt.outcome.bindings.kept !== ir.entities.find((e) => e.id === "kept")?.worldRef ||
      !receipt.outcome.bindings.parcel ||
      !bound.view.asset(receipt.outcome.bindings.parcel)
    )
      return { kind: "Stale" };
    const current = () =>
      !lifetime.aborted &&
      journal.head() === bound.head &&
      journal.read() === bound.view &&
      journal.receipt(ir.commandId) === receipt;
    let opening = false,
      active = false;
    return {
      kind: "Committed",
      async display(open) {
        if (opening || active || !current()) throw Error("Inactive publication");
        opening = true;
        try {
          const next = await open();
          if (next.journal !== journal || !current()) {
            next.dispose();
            throw Error("Projection changed during activation");
          }
          active = true;
          return next;
        } finally {
          opening = false;
        }
      },
    };
  }

  return {
    title: "Add a connected parcel",
    controls(host) {
      const type = choices(Object.fromEntries(offers)),
        target = choices(Object.fromEntries([...targets].map(([id]) => [id, id.slice(5)])));
      const coordinate = () => {
        const input = element("input");
        input.type = "text";
        input.inputMode = "numeric";
        input.placeholder = "Auto";
        input.maxLength = 3;
        return input;
      };
      const x = coordinate(),
        z = coordinate();
      host.append(
        element(
          "p",
          "Keep the existing survey and add one parcel with a required road. Leave both coordinates empty for automatic placement, or enter cells 0–" +
            String(size - 1) +
            ".",
        ),
        labeled("New parcel", type),
        labeled("Connect to", target),
        labeled("Parcel X", x),
        labeled("Parcel Z", z),
      );
      return () =>
        new Map([
          ["type", type.value],
          ["target", target.value],
          ["x", x.value],
          ["z", z.value],
        ]);
    },
    async review(fields) {
      const retired = () => !live() || consumed;
      if (retired()) throw Error("Retired survey");
      issued = undefined;
      const ticket = ++generation;
      const type = fields.get("type"),
        target = fields.get("target"),
        peer = target && targets.get(target);
      if (!target || !peer || !type || !offers.has(type)) throw Error("Unknown parcel");
      const x = fields.get("x") ?? "",
        z = fields.get("z") ?? "";
      const pinned = !!(x || z);
      if (
        pinned &&
        ![x, z].every((value) => /^(0|[1-9][0-9]*)$/u.test(value) && Number(value) < size)
      )
        throw Error("Invalid parcel pin");
      const draft: GenerationDraft = {
        op: "World.Generate",
        schemaVersion: 1,
        commandId: "player:add-" + crypto.randomUUID(),
        world: head.world,
        timeline: head.timeline,
        catalog: head.catalog,
        seed: head.seed,
        expectedRevision: head.revision,
        context: siteContext,
        scope: { frame: siteFrame, unit: "m", min: [0, -64, 0], max: [side, 256, side] },
        commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
        entities: [
          { id: "survey", type: siteRoot, reuse: "existing-only", worldRef: ground.id },
          { id: "kept", type: peer, reuse: "existing-only", worldRef: target },
          { id: "parcel", type, reuse: "new" },
        ],
        ...(pinned && {
          shapes: {
            spot: {
              kind: "point" as const,
              position: [(Number(x) + 0.5) * cellSize, 0, (Number(z) + 0.5) * cellSize] as const,
            },
          },
        }),
        constraints: [
          author.require("spacing", "site:resolution", cellSize),
          author.require("join", "site:connect", author.ref("kept"), author.ref("parcel"), 1),
          ...(pinned
            ? [author.require("pin", "site:at", author.ref("parcel"), author.shape("spot"))]
            : []),
        ],
      };
      const command = canonicalJson(draft);
      const result = await admission.admit(command);
      if (result.kind !== "Admitted" || retired() || generation !== ticket)
        throw Error("Stale parcel review");
      issued = freezeData({
        command,
        ir: result.ir,
        hash: result.hash,
        seed: head.seed,
        identity: { world: head.world, timeline: head.timeline },
      });
      return issued;
    },
    submit(request, signal) {
      // Claim only this review object. Equal-looking copies, earlier renders and double
      // clicks do not convey the session approval, even before the first await.
      if (!issued || issued !== request || consumed) throw Error("Inactive review");
      consumed = true;
      issued = undefined;
      return deliver(request, signal);
    },
  };
}
