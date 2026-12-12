import { author, canonicalJson, GenerationGateway, parseWorldSeed } from "@scenurgy/contracts";
import { circulationModule } from "@scenurgy/settlement-pack/manifest";
import { installation } from "../../composition/installed-packs";
import { allocatePlayerDraft, playerGenesis, PlayerRefusal, requireField } from "./contract";
import type { PlayerCapability, PlayerDraftContext, PlayerFields } from "./contract";

async function installed() {
  const host = await installation.resolve(circulationModule);
  return { host, kit: await host.installedTerraceCirculation() };
}
async function genesis(context: PlayerDraftContext) {
  return playerGenesis(context, (await installed()).kit.metadata.lock);
}
async function admission(context: PlayerDraftContext) {
  const { host, kit } = await installed();
  const head = playerGenesis(context, kit.metadata.lock);
  return { metadata: kit.metadata, authority: host.circulationAuthority(head, kit) };
}
async function review(context: PlayerDraftContext, command: string) {
  const { metadata, authority } = await admission(context);
  const result = await new GenerationGateway(metadata, authority).admit(command);
  if (result.kind !== "Admitted") throw Error("Expected a World.Generate request");
  return { ...context, command, hash: result.hash, ir: result.ir };
}

const access = "terrace-access",
  length = "terrace-length",
  width = "terrace-width";
const choices = {
  [access]: ["Upper floor", "Upper floor (+1.75 m)", "Upper floor (−4.50 m)", "Street level"],
  [length]: ["3.5", "4", "4.5", "5", "5.5", "6", "6.5", "7", "7.5", "8"],
  [width]: ["1.5", "2", "2.5", "3"],
};
function selected(fields: PlayerFields, key: keyof typeof choices) {
  const value = requireField(fields, key);
  if (!choices[key].includes(value)) throw Error("Unknown terrace requirement");
  return value;
}

/** The form asks for an entrance and its destination. Do not prescribe
 * an approach builder, a stair, a rise count or any part's location.
 * Advanced JSON uses the full installed vocabulary and the same grant. */
export const terrace: PlayerCapability = {
  id: "terraces",
  title: "Terraced passages",
  viewportLabel: "Generated terraced passages",
  promptHint: "Street or upper hall into rock. First 2 m open.",
  requirementsHint:
    "Link a street or an upper floor to a covered path in rock. The first 2 m are open. Upper offsets are measured from the hall centre.",
  cameraHint:
    "Drag to orbit. Cycle through the measured openings or use free flight. Walking is unavailable.",
  parameters: [
    { id: access, label: "Passage access", initial: "Upper floor", choices: choices[access] },
    { id: length, label: "Path length (m)", initial: "5.5", choices: choices[length] },
    { id: width, label: "Clear width (m)", initial: "2", choices: choices[width] },
  ],
  genesis,
  admission,
  review,
  async author(seed, suffix, fields) {
    const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
    const { host, kit } = await installed();
    const entry = selected(fields, access),
      upper = entry !== "Street level";
    const design =
      entry === "Upper floor (+1.75 m)"
        ? "ridgeworks:gallery.design"
        : entry === "Upper floor (−4.50 m)"
          ? "ridgeworks:offset.design"
          : undefined;
    const source = author.ref("approach"),
      end = author.ref("passage");
    const command = {
      ...host.circulationDraft(playerGenesis(context, kit.metadata.lock)),
      seed: context.seed,
      entities: [
        {
          id: "approach",
          type: upper ? "circulation:Shelter" : "circulation:Run",
          ...(design && { design }),
        },
        { id: "passage", type: upper ? "terraces:CoveredRun" : "terraces:LevelRun" },
      ],
      constraints: [
        ...(upper
          ? [
              author.require("loft", "circulation:upperAccess", source),
              author.require("street", "circulation:approachable", source),
            ]
          : []),
        author.require("join", "circulation:continues", source, end),
        author.require("length", "circulation:length", end, {
          value: Number(selected(fields, length)),
          unit: "m",
        }),
        author.require("width", "circulation:width", end, {
          value: Number(selected(fields, width)),
          unit: "m",
        }),
      ],
    };
    return review(context, canonicalJson(command));
  },
  async open(source, controls, telemetry, signal) {
    const span = telemetry.start("player.terraces.open"),
      parent = telemetry.extract(telemetry.inject(span));
    const observe = (phase: string) => telemetry.observe(phase, parent);
    const { canvas, status, step } = controls;
    let shown = false;
    try {
      const { host, kit } = await installed();
      signal.throwIfAborted();
      const journal = await (async () => {
        // Recovery never creates a replacement root, not even when rendering fails.
        if (source.kind === "restored") return source.journal;
        const [{ WorldJournal }, { installedWorldGeneration }] = await Promise.all([
          import("@scenurgy/world"),
          import("../../composition/installed"),
        ]);
        const writer = new WorldJournal(playerGenesis(source.request, kit.metadata.lock), {
          instrumentation: { start: observe },
        });
        const service = await installedWorldGeneration({
          observe,
          ...(controls.trace && { trace: controls.trace }),
        });
        const result = await service.handle(writer, source.request.command, signal);
        if (result.kind !== "Committed") {
          const reason = result.kind === "Unresolved" ? result.reason : result.kind;
          span.setAttribute("scenurgy.generation.refusal", reason);
          throw new PlayerRefusal("Terraced passages could not be committed (" + reason + ").");
        }
        if (result.outcome.hash !== source.request.hash) throw Error("Terrace review mismatch");
        return writer;
      })();
      const head = journal.head();
      const district = await host.restoreCirculation(journal, signal, kit);
      if (!district) throw Error("Terrace readback unavailable");
      const [{ terraceProjection }, { openStaticSurfaceView }] = await Promise.all([
        import("./terrace-projection"),
        import("../../rendering/static-surfaces"),
      ]);
      signal.throwIfAborted();
      const { scene, overview, views, evidence } = terraceProjection(journal, district);
      const view = await openStaticSurfaceView(canvas, scene, {
        signal,
        observe,
        camera: overview,
      });
      let index = 0,
        closed = false;
      const label = () => {
        const current = views[index],
          next = views[(index + 1) % views.length];
        if (!current || !next) throw Error("Missing terrace angle");
        status.dataset.angle = current.label;
        step.textContent = "View " + next.label;
      };
      const cycle = () => {
        if (signal.aborted || closed) return;
        index = (index + 1) % views.length;
        view.setCamera(views[index]?.camera ?? overview);
        label();
      };
      const dispose = () => {
        if (closed) return;
        closed = true;
        step.removeEventListener("click", cycle);
        view.dispose();
      };
      try {
        signal.throwIfAborted();
        if (journal.head() !== head) throw Error("Stale terrace readback");
        const measured = view.report();
        step.disabled = step.hidden = views.length < 2;
        step.addEventListener("click", cycle);
        label();
        Object.assign(status.dataset, {
          view: "terraces",
          worldId: head.world,
          timeline: head.timeline,
          worldRevision: String(head.revision),
          worldSource: source.kind,
          worldSeed: head.seed,
          visualReady: "true",
          collisionReady: "false",
          triangles: String(measured.triangles),
          owners: String(evidence.entities.length),
          transfers: String(district.transfers?.length ?? 0),
        });
        status.textContent = "Terrace survey ready. Orbit or fly to inspect.";
        if (controls.inspect)
          void Promise.resolve(evidence)
            .then(controls.inspect)
            .catch(() => {});
        span.setAttribute("scenurgy.surface.triangles", measured.triangles);
        shown = true;
        return { journal, flight: view.flight, dispose };
      } catch (error) {
        dispose();
        throw error;
      }
    } finally {
      telemetry.finish(span, signal.aborted ? "cancelled" : shown ? "ok" : "error");
    }
  },
};

/** A new, explicit option. Neither the initial form nor other locks are migrated. */
export const registration = { order: 50, capability: terrace };
