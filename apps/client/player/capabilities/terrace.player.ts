import type { Scene } from "@babylonjs/core/scene";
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
    "Drag to orbit. Cycle views or fly. When walking, use W/A/S/D and approach the stairs head-on.",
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
        const [{ WorldJournal }, { InstalledLayoutRegistry }] = await Promise.all([
          import("@scenurgy/world"),
          import("@scenurgy/generation"),
        ]);
        signal.throwIfAborted();
        const writer = new WorldJournal(playerGenesis(source.request, kit.metadata.lock), {
          instrumentation: { start: observe },
        });
        // Admission and execution share this exact installation. A terrace session
        // needs neither the stock circulation lock nor unrelated pack deployments.
        const service = new InstalledLayoutRegistry([host.circulationCapability(kit)], {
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
      const { readTerraceScene } = await import("./terrace-contacts");
      const recovered = await readTerraceScene(journal, signal);
      if (!recovered) throw Error("Terrace readback unavailable");
      const { district, access: area } = recovered;
      const [{ terraceProjection }, { openStaticSurfaceView }] = await Promise.all([
        import("./terrace-projection"),
        import("../../rendering/static-surfaces"),
      ]);
      signal.throwIfAborted();
      const { scene, overview, views, evidence } = terraceProjection(journal, district, {
        finishStudy: true,
      });
      // Install into the same scene as the visible frame, but keep the action
      // off the shared controls until the current attempt finishes opening.
      const button = document.createElement("button");
      button.type = "button";
      button.hidden = button.disabled = true;
      button.className = step.className;
      const walking = area
        ? (await import("../grounded-view")).createGroundedView(
            {
              ...area,
              ...(source.kind === "restored" && source.viewpoint && { saved: source.viewpoint }),
            },
            { ...controls, step: button },
            signal,
            observe,
          )
        : undefined;
      signal.throwIfAborted();
      status.dataset.collisionReady = "false";
      status.dataset.walkMode = "unavailable";
      let viewport: Scene | undefined;
      const visual = new AbortController();
      const view = await openStaticSurfaceView(canvas, scene, {
        signal,
        observe,
        camera: overview,
        installInteraction: async (world, orbit) => {
          viewport = world;
          const release = await walking?.install(world, orbit);
          return () => {
            visual.abort();
            release?.();
          };
        },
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
      // The grounded installer can revoke walking on a live-lease change,
      // not just a click. Restore camera controls on either kind of handoff.
      const cameras = () => {
        step.disabled = step.hidden = views.length < 2 || status.dataset.walkMode === "walking";
      };
      const mode = new MutationObserver(cameras);
      const dispose = () => {
        if (closed) return;
        closed = true;
        mode.disconnect();
        if (status.dataset.worldId === head.world && status.dataset.timeline === head.timeline) {
          delete status.dataset.terraceDetail;
          delete status.dataset.residentTriangles;
        }
        button.remove();
        step.removeEventListener("click", cycle);
        view.dispose();
      };
      try {
        signal.throwIfAborted();
        if (journal.head() !== head) throw Error("Stale terrace readback");
        const measured = view.report();
        if (walking) {
          step.after(button);
          mode.observe(status, { attributeFilter: ["data-walk-mode"] });
        }
        cameras();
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
          ...(area && { witness: area.witness }),
          triangles: String(measured.triangles),
          residentTriangles: String(measured.triangles),
          terraceDetail: "static",
          owners: String(evidence.entities.length),
          transfers: String(district.transfers?.length ?? 0),
        });
        // Never block a usable view, contact lease or save on the optional
        // camera-driven detail module. It cannot change the native backend.
        const installedScene = viewport;
        if (installedScene) {
          void import("./terrace-camera")
            .then(({ followTerrace }) =>
              followTerrace(
                [journal, district, installedScene, visual.signal, observe],
                (tier, original, resident) => {
                  if (closed || signal.aborted || visual.signal.aborted) return;
                  status.dataset.residentTriangles = String(
                    measured.triangles - original + resident,
                  );
                  status.dataset.terraceDetail = tier;
                },
              ),
            )
            .catch(() => {
              // A declined optional representation leaves the full surface intact.
              // Report the refusal independently of World and contact readiness.
              if (!signal.aborted && !visual.signal.aborted)
                observe("player.terraces.detail").finish("error");
            });
        }
        status.textContent =
          status.getAttribute("data-walk-mode") === "walking"
            ? "Walking on checked ground."
            : status.getAttribute("data-collision-ready") === "true"
              ? "Terrace survey ready. Orbit, fly or walk from the approach."
              : "Terrace survey visible. Grounded walking is unavailable.";
        if (controls.inspect)
          void Promise.resolve(evidence)
            .then(controls.inspect)
            .catch(() => {});
        span.setAttribute("scenurgy.surface.triangles", measured.triangles);
        shown = true;
        return {
          journal,
          flight: view.flight,
          ...(walking && { viewpoint: walking.viewpoint }),
          dispose,
        };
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
