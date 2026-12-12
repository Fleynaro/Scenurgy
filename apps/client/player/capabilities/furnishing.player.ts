import { installation } from "../../composition/installed-packs";
import { furnishingModule } from "@scenurgy/interior-pack/manifest";
import {
  author,
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { ConstraintDraft, GenerationDraft } from "@scenurgy/contracts";
import type { FloorOperations } from "@scenurgy/interior-pack/specialists";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import type { DisplayInstance } from "../../assets/preview/asset-preview-renderer";
import { allocatePlayerDraft, playerGenesis, PlayerRefusal, requireField } from "./contract";
import type { PlayerCapability, PlayerDraftContext, PlayerFields } from "./contract";

/** @param historical - Retained metadata for an imported preset or checkpoint.
 * @param context - Host-issued root identity. @returns Exact linked installation for all input methods. */
async function genesis(context: PlayerDraftContext, historical: boolean | "stock" = false) {
  const { playerFloorEdition } = await import("./floor-installation");
  return playerGenesis(context, (await playerFloorEdition(historical)).metadata.lock);
}
/** @param historical - Use the retained edition only for its exact previously issued lock.
 * @param context - Independent host context. @returns Read-only review authority. */
async function admission(context: PlayerDraftContext, historical: boolean | "stock" = false) {
  const [{ floorAuthority }, { playerFloorEdition }] = await Promise.all([
    installation.resolve(furnishingModule),
    import("./floor-installation"),
  ]);
  return {
    metadata: (await playerFloorEdition(historical)).metadata,
    authority: floorAuthority(await genesis(context, historical)),
  };
}
/** @param historical - Preserve the reviewed lock on later edits.
 * @param context - Retained grant. @param command - Exact editable wire bytes. @returns Admitted identity and hash. */
async function review(
  context: PlayerDraftContext,
  command: string,
  historical: boolean | "stock" = false,
) {
  const { metadata, authority } = await admission(context, historical);
  const result = await new GenerationGateway(metadata, authority).admit(command);
  if (result.kind !== "Admitted") throw Error("Expected a generation command");
  return { ...context, command, hash: result.hash, ir: result.ir };
}

/** Preset data for the simple form. JSON may request multiple stations, unassigned
 * objects and individual materials, without installing another capability.
 * @param context - Newly allocated root. @param fields - Snapshot of the visible selections.
 * @returns Ordinary authored requirements. No geometry or placement math runs here. */
async function formDraft(
  context: PlayerDraftContext,
  fields: PlayerFields,
): Promise<GenerationDraft> {
  const { emptyFloorDraft } = await installation.resolve(furnishingModule);
  const { floorPolicy: p } = await import("@scenurgy/interior-pack");
  const base = emptyFloorDraft(await genesis(context));
  const count = requireField(fields, "seat-count"),
    timber = requireField(fields, "wood");
  if (!/^[1-6]$/u.test(count)) throw RangeError("Unsupported seat count");
  const seats = Array.from({ length: Number(count) }, (_, i) => "seat" + String(i + 1));
  const station = author.ref("worktop");
  const constraints: ConstraintDraft[] = [
    author.require("topFinish", p.wood, station, timber),
    author.require("base", p.style, station, requireField(fields, "base-style")),
  ];
  const accent = requireField(fields, "accent");
  // A uniform construction is a requirement on the assignment group, so an
  // editor can attach another member without copying one clause per seat.
  const user = author.variable("user");
  const derive: ConstraintDraft[] = [
    author.require("construction", p.style, user, requireField(fields, "seat-style")),
  ];
  const matched = accent === "Match set";
  if (matched) derive.push(author.require("finish", p.wood, user, timber));
  for (const name of seats) {
    const seat = author.ref(name);
    constraints.push(author.require("assigned." + name, p.assigned, station, seat));
    // An explicit exception must live outside a hard universal requirement.
    // Keep the original per-member contracts when the user selects an accent.
    if (!matched)
      constraints.push(
        author.require("finish." + name, p.wood, seat, name === seats[0] ? accent : timber),
      );
  }
  const exception = requireField(fields, "orientation") === "Face away";
  return {
    ...base,
    entities: [
      { id: "worktop", type: p.station, reuse: "new" },
      ...seats.map((id) => ({ id, type: p.member, reuse: "new" as const })),
    ],
    constraints,
    rules: [
      {
        id: "local:construction",
        match: { type: p.member, as: "user", within: { ref: "worktop" }, via: p.assigned },
        derive,
      },
    ],
    ...(exception && {
      overrides: [
        {
          id: "firstOrientation",
          rule: p.useRule,
          effect: "orientation",
          selector: { ref: "seat1" },
          replacement: author.require("reverse", p.away, station, author.ref("seat1")),
        },
      ],
    }),
  };
}

/** One installation for every supported indoor stock arrangement. */
export const furnishing: PlayerCapability = {
  id: "furnishing",
  title: "Furniture layout",
  viewportLabel: "Generated furniture layout",
  async promptExtensions() {
    const [{ playerFloorEdition }, { floorContext }, { promptExtensions }] = await Promise.all([
      import("./floor-installation"),
      installation.resolve(furnishingModule),
      import("./prompt-extensions"),
    ]);
    const [active, stock] = await Promise.all([playerFloorEdition(), playerFloorEdition("stock")]);
    return promptExtensions(active.metadata, stock.metadata, floorContext.setting);
  },
  promptHint:
    "One table with 1–6 seats on an 8 m square floor. Use accent=Match set for uniform timber. For several tables, independent pieces, or a functional goal without a named table, request catalog. Up to eight roles including inferred ones.",
  requirementsHint:
    "Place seats around a table on an 8 × 8 m floor. Change the first seat independently, or edit the assignments in Director JSON.",
  cameraHint:
    "Drag to orbit. Scroll or pinch to zoom. Select a piece to inspect its material and owner.",
  parameters: [
    { id: "seat-count", label: "Seats", initial: "4", choices: ["1", "2", "3", "4", "5", "6"] },
    { id: "base-style", label: "Table base", initial: "trestle", choices: ["trestle", "apron"] },
    {
      id: "seat-style",
      label: "Chair construction",
      initial: "ladder",
      choices: ["ladder", "upholstered"],
    },
    { id: "wood", label: "Timber", initial: "oak", choices: ["oak", "walnut"] },
    {
      id: "accent",
      label: "First chair timber",
      initial: "walnut",
      choices: ["Match set", "walnut", "oak"],
    },
    {
      id: "orientation",
      label: "First chair direction",
      initial: "Face table",
      choices: ["Face table", "Face away"],
    },
  ],
  genesis: (context) => genesis(context),
  admission: (context) => admission(context),
  review: (context, command) => review(context, command),
  async author(seed, suffix, fields) {
    const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
    return review(context, canonicalJson(await formDraft(context, fields)));
  },
  async open(source, { canvas, step, status, inspect, trace: reportDecision }, telemetry, signal) {
    const { acquireBrowserCompute } = await import("../../compute/compute-browser");
    signal.throwIfAborted();
    const span = telemetry.start("player.furnishing.open"),
      trace = telemetry.inject(span);
    const parent = telemetry.extract(trace);
    const observe = (phase: string) => telemetry.observe(phase, parent);
    const { port: pool, release: releasePool } = acquireBrowserCompute(signal);
    let ready = false;
    const original = step.textContent;
    let release: (() => void) | undefined;
    const dispose = () => {
      try {
        release?.();
        release = undefined;
        step.hidden = step.disabled = true;
        step.textContent = original;
      } finally {
        releasePool();
      }
    };
    try {
      const [
        host,
        { InstalledLayoutRegistry },
        { runStaticAsset },
        { planFloor },
        { materializeWorldAssetView, worldAssetDetail },
        { linkSurfaceProfiles },
        { bundledAssetPacks },
      ] = await Promise.all([
        installation.resolve(furnishingModule),
        import("@scenurgy/generation"),
        import("../../assets/committed/static-asset-client"),
        import("../../assets/committed/floor-work"),
        import("../../world/world-asset-view"),
        import("@scenurgy/asset-runtime"),
        import("../../assets/committed/installed-packs"),
      ]);
      const root =
        source.kind === "fresh" ? await this.genesis(source.request) : source.journal.head();
      const { playerFloorForLock } = await import("./floor-installation");
      const edition = await playerFloorForLock(root.catalog);
      const { manifests } = edition,
        setting = host.floorContext.setting;
      // The exact installation owns the appearance table. Neither a worker
      // display reply nor a Director draft can supply new material factors.
      const surfaces = await linkSurfaceProfiles(edition.metadata, { setting }, bundledAssetPacks);
      let referenceBuilds = 0;
      const operations: FloorOperations = {
        measure: (job, stop) => {
          referenceBuilds++;
          return runStaticAsset(pool, { ...job, manifests, setting }, telemetry, stop, trace);
        },
        propose: (plan, stop) => planFloor(pool, plan, telemetry, trace, stop),
      };
      signal.throwIfAborted();
      const { WorldJournal } = await import("@scenurgy/world");
      const journal =
        source.kind === "restored"
          ? source.journal
          : new WorldJournal(await this.genesis(source.request), {
              instrumentation: { start: observe },
            });
      let evidence: GenerationEvidence | undefined;
      const collect =
        inspect &&
        ((report: GenerationEvidence) => {
          evidence = report;
        });
      // Worker and inspection ports belong to this session's verified installation.
      // Dispatch on the receiving World each time, including read-only picks after
      // recovery. Neither a command nor a hit may select another catalog or worker.
      const gateway = new InstalledLayoutRegistry(
        [host.furnishingCapability(edition, operations, collect ? { inspect: collect } : {})],
        { observe, ...(reportDecision && { trace: reportDecision }) },
      );
      let roles:
        | ReturnType<typeof host.publishedFloorOwners>
        | Awaited<ReturnType<typeof host.restoreFurnishing>>;
      if (source.kind === "fresh") {
        const result = await gateway.handle(journal, source.request.command, signal);
        if (result.kind !== "Committed") {
          const reason = result.kind === "Unresolved" ? result.reason : result.kind;
          span.setAttribute("scenurgy.floor.refusal", reason);
          throw new PlayerRefusal("Floor generation stopped (" + reason + ").");
        }
        if (result.outcome.hash !== source.request.hash) {
          span.setAttribute("scenurgy.floor.refusal", "ReceiptHashMismatch");
          throw new PlayerRefusal(
            "The floor receipt differs from the reviewed request (ReceiptHashMismatch).",
          );
        }
        // The current writer just independently verified these poses. Request only
        // render buffers now. Cold launch has no live provenance and must remeasure.
        roles = host.publishedFloorOwners(journal, result.outcome);
      } else roles = await host.restoreFurnishing(journal, operations, signal, edition, collect);
      signal.throwIfAborted();
      if (evidence && inspect) {
        void Promise.resolve(evidence)
          .then(inspect)
          .catch(() => {
            /* Opening the independently verified World does not depend on its inspector. */
          });
      }
      span.setAttribute("scenurgy.floor.reference_builds", referenceBuilds);
      const views: DisplayInstance[] = [];
      // At most one reference job and one transfer at a time, including on a one-worker host.
      // Every demand is checked against the authoritative binding again after transfer.
      for (const { owner, type } of roles) {
        const demand = { owner, type, setting, manifests, level: 0 };
        const view = await materializeWorldAssetView(
          journal,
          demand,
          pool,
          telemetry,
          signal,
          trace,
        );
        views.push({
          owner,
          type,
          geometry: view.geometry,
          placement: view.binding.pose,
          detail: worldAssetDetail(journal, demand, view.binding, pool, telemetry, trace),
        });
      }
      const witness = await canonicalHash(roles.map((r) => journal.read().asset(r.owner)));
      const { createAssetGroupRenderer, previewViews } = await import(
        "../../assets/preview/asset-preview-renderer"
      );
      const renderer = await createAssetGroupRenderer(
        canvas,
        views,
        telemetry,
        signal,
        trace,
        (settled, coarse, triangles) => {
          if (signal.aborted) return;
          status.dataset.lodReady = String(settled);
          status.dataset.coarsePieces = String(coarse);
          status.dataset.triangles = String(triangles);
        },
        surfaces,
      );
      release = renderer.dispose;
      signal.addEventListener("abort", renderer.dispose, { once: true });
      await renderer.setView("Perspective");
      signal.throwIfAborted();
      const head = journal.head(),
        report = renderer.report();
      Object.assign(status.dataset, {
        worldId: head.world,
        worldRevision: String(head.revision),
        worldSeed: head.seed,
        timeline: head.timeline,
        worldSource: source.kind,
        view: "Perspective",
        visualReady: "true",
        collisionReady: "false",
        recipe: witness,
        triangles: String(report.triangles),
        pieces: String(roles.length),
        referenceBuilds: String(referenceBuilds),
        draws: String(report.draws),
        visibleParts: String(report.parts),
      });
      const summary = String(roles.length) + " pieces ready";
      status.textContent = summary;
      let index = 0;
      const update = () => {
        step.textContent = "View " + String(previewViews[(index + 1) % previewViews.length]);
      };
      update();
      step.disabled = step.hidden = false;
      step.addEventListener(
        "click",
        () => {
          const view = previewViews[(index + 1) % previewViews.length];
          if (!view || step.disabled) return;
          step.disabled = true;
          void renderer
            .setView(view)
            .then(() => {
              if (signal.aborted) return;
              index = (index + 1) % previewViews.length;
              update();
              status.dataset.view = view;
              step.disabled = false;
            })
            .catch((error: unknown) => {
              if (!signal.aborted) console.error(error);
            });
        },
        { signal },
      );
      let selection = 0;
      canvas.addEventListener(
        "click",
        (event) => {
          if (renderer.flight.active) return;
          const rect = canvas.getBoundingClientRect();
          const hit = renderer.pick(
            event.clientX - rect.left - canvas.clientLeft,
            event.clientY - rect.top - canvas.clientTop,
          );
          const ticket = ++selection;
          const selected = hit?.owner && roles.find((r) => r.owner === hit.owner);
          if (!hit || !selected) {
            status.textContent = summary;
            return;
          }
          const title = [hit.owner, hit.part, hit.appearance].join(" · ");
          status.textContent = title;
          // A triangle identifies a selected owner. Only the authorized
          // logical query can tell us whether it has assigned neighbours.
          const scope = host.useScope(selected, edition);
          void gateway
            .handle(
              journal,
              {
                schemaVersion: 1,
                op: "World.Query",
                world: head.world,
                timeline: head.timeline,
                catalog: head.catalog,
                revision: head.revision,
                selector: { kind: "members", ...scope },
              },
              signal,
            )
            .then((reply) => {
              if (signal.aborted || ticket !== selection || reply.kind !== "Query") return;
              const list = reply.entities.map((r) => r.id).join(", ");
              const complete = reply.completeness.kind === "closed" && !reply.next;
              // Old saves may lack an exact closure. Never infer "none" from a
              // missing certificate, even when a page happens to be empty.
              status.textContent =
                title +
                " · " +
                (scope.direction === "out" ? "Assigned seats" : "Station") +
                " – " +
                (complete ? list || "none" : "unconfirmed");
            })
            .catch(() => {
              if (!signal.aborted && ticket === selection)
                status.textContent = title + " · Assignment unavailable";
            });
        },
        { signal },
      );
      span.setAttribute("scenurgy.floor.instances", roles.length);
      telemetry.log("debug", "player.furnishing.ready", span);
      ready = true;
      return { journal, flight: renderer.flight, dispose };
    } finally {
      if (!ready) dispose();
      telemetry.finish(span, signal.aborted ? "cancelled" : ready ? "ok" : "error");
    }
  },
};

/** Historical editions participate only in pinned imports and recovery. Their
 * presence must not add a second furniture menu or upgrade the command hash. */
function retainedCapability(edition: true | "stock"): PlayerCapability {
  return {
    ...furnishing,
    genesis: (context) => genesis(context, edition),
    admission: (context) => admission(context, edition),
    review: (context, command) => review(context, command, edition),
    async author(seed, suffix, fields) {
      const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
      const draft = await formDraft(context, fields);
      return review(
        context,
        canonicalJson({ ...draft, catalog: (await genesis(context, edition)).catalog }),
        edition,
      );
    },
  };
}

export const retainedFurnishing = retainedCapability(true);
const stockFurnishing = retainedCapability("stock");

/** @returns Extra exact stock-only recipient when a compatible installed extension changes the active lock. */
export async function retainedFloorRecipients() {
  const { playerFloorEdition } = await import("./floor-installation");
  const active = await playerFloorEdition(),
    stock = await playerFloorEdition("stock");
  return active.metadata.lock === stock.metadata.lock
    ? [retainedFurnishing]
    : [retainedFurnishing, stockFurnishing];
}

/** Trusted menu order is independent of the order in which modules were discovered. */
export const registration = {
  order: 30,
  capability: furnishing,
  retained: retainedFloorRecipients,
};
