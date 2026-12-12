import { installation } from "../../composition/installed-packs";
import { portalsModule } from "@scenurgy/nature-pack/manifest";
import { canonicalJson, GenerationGateway, parseSymbol, parseWorldSeed } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { WorldGenesis, WorldJournal } from "@scenurgy/world";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import type { restoreTerrainPortal } from "@scenurgy/nature-pack/portals";
import { allocatePlayerDraft, playerGenesis, PlayerRefusal, requireField } from "./contract";
import type { PlayerCapability, PlayerDraftContext, PlayerFields } from "./contract";

/** Only the installed host chooses this lock. The form selects envelope/path requirements;
 * it cannot instruct a provider to excavate, insert an opening or trust a submitted mesh. */
async function genesis(context: PlayerDraftContext): Promise<WorldGenesis> {
  const { installedTerrainPortals } = await import("@scenurgy/nature-pack/portals/input");
  const { catalog } = await installedTerrainPortals();
  return playerGenesis(context, catalog);
}
/** @param context - Independently allocated root. @returns Installation-scoped review grant. */
async function admission(context: PlayerDraftContext) {
  const { installedTerrainPortals, terrainPortalInputAuthority } = await import(
    "@scenurgy/nature-pack/portals/input"
  );
  const head = await genesis(context),
    { metadata } = await installedTerrainPortals();
  return { metadata, authority: terrainPortalInputAuthority(head) };
}
/** @param context - Original grant. @param command - Exact edited bytes. @returns Admitted request. */
async function review(context: PlayerDraftContext, command: string) {
  const { metadata, authority } = await admission(context);
  const gate = new GenerationGateway(metadata, authority);
  const result = await gate.admit(command);
  if (result.kind !== "Admitted") throw Error("Expected a World.Generate request");
  return { ...context, command, hash: result.hash, ir: result.ir };
}

/** Bound form decimals before converting to binary64. At most three fractional digits
 * and three integer digits make every emitted decimal token round-trip unambiguously.
 * General Director JSON keeps the stricter gateway's original byte/precision policy. */
function metres(fields: PlayerFields, id: string) {
  const value = requireField(fields, id);
  if (!/^-?(?:0|[1-9][0-9]{0,2})(?:\.[0-9]{1,3})?$/u.test(value))
    throw Error("Enter finite frame metres with at most three decimal places");
  return Number(value);
}

/** Translate checked paths to a view of the exterior approach; no preset coordinates,
 * generated triangles or a "camera path" may substitute for a physical witness. */
function approachCamera(
  from: readonly [number, number],
  to: readonly [number, number],
  floorM: number,
  widthM: number,
  heightM: number,
) {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  if (!Number.isFinite(length) || length <= 0) throw Error("No directed approach");
  const x = (to[0] - from[0]) / length,
    z = (to[1] - from[1]) / length;
  const target: Vec3 = [
    from[0] + x * length * 0.55,
    floorM + heightM * 0.42,
    from[1] + z * length * 0.55,
  ];
  const eye: Vec3 = [
    from[0] - x * widthM * 1.45 - z * widthM * 0.55,
    floorM + heightM * 1.1,
    from[1] - z * widthM * 1.45 + x * widthM * 0.55,
  ];
  return { eye, target };
}

/** @param journal - Source of the actual role binding. @param portal - Independently remeasured
 * published passage. @param restored - Historical read with no original rule trace.
 * @param constraint - Reviewed root ID when available. @returns Geometry and clearance evidence
 * in frame metres, excluding transient mesh buffers. */
export function inspectTerrainPortal(
  journal: WorldJournal,
  portal: NonNullable<Awaited<ReturnType<typeof restoreTerrainPortal>>>,
  restored: boolean,
  constraint?: string,
): GenerationEvidence {
  const role = Object.entries(
    journal.batchAtRevision(portal.provenance.revision)?.outcome.bindings ?? {},
  ).find(([, value]) => value === portal.owner)?.[0];
  const entity = journal.read().entity(portal.owner),
    asset = journal.read().asset(portal.owner);
  if (!role || !entity || !asset) throw Error("Missing confirmed portal owner");
  const clearWidthM = portal.metrics.clearWidthMm / 1000,
    headroomM = portal.metrics.headroomMm / 1000,
    lengthM = portal.metrics.lengthMm / 1000;
  const path = portal.actualPath.vertices.map((p) => "(" + p.join(", ") + ")").join(" → ");
  return {
    ...(restored && { partial: true }),
    effects: [],
    entities: [
      {
        role,
        owner: entity.id,
        type: entity.types.join(", "),
        provider: asset.recipe.provider,
        description: `${path} m · ${String(clearWidthM)} m clear width · ${String(headroomM)} m headroom · ${String(lengthM)} m long`,
        detail: {
          actualPath: portal.actualPath,
          clearWidthM,
          headroomM,
          lengthM,
          floorM: portal.metrics.floorMm / 1000,
          requested: portal.placement,
          ...(constraint && { verifiedConstraint: constraint }),
          metrics: portal.metrics,
          frame: portal.frame,
          pose: asset.pose,
          witness: portal.witness,
          recipeDigest: asset.recipe.digest,
          provenance: portal.provenance,
        },
      },
    ],
  };
}

export const subtractiveGround: PlayerCapability = {
  id: "terrain-portal",
  title: "Terrain passage",
  promptHint:
    "One straight X or Z passage in a 12 m square survey. For a clear opening, use integral widths and headroom in metres, centre on a half cell for odd widths and a whole cell for even widths. Defaults cross the open ground boundary into raised rock.",
  requirementsHint:
    "Choose a straight X or Z route from open ground into raised rock on the 12 × 12 m survey. The opening must fit the one-metre grid and cannot cut protected rock.",
  cameraHint:
    "Drag to orbit. Choose Walk on ground for first person. Use W/A/S/D or the movement buttons. Drag to look, or turn with the left and right arrows.",
  viewportLabel: "Generated terrain passage",
  parameters: [
    { id: "portal-from-x", label: "Start X (m)", initial: "2" },
    { id: "portal-from-z", label: "Start Z (m)", initial: "9.5" },
    { id: "portal-to-x", label: "End X (m)", initial: "10" },
    { id: "portal-to-z", label: "End Z (m)", initial: "9.5" },
    { id: "portal-width", label: "Clear width (m)", initial: "3" },
    { id: "portal-headroom", label: "Headroom (m)", initial: "3" },
  ],
  genesis,
  admission,
  review,
  async author(seed, suffix, fields) {
    const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
    const { terrainPortalDraft } = await import("@scenurgy/nature-pack/portals/input");
    const head = await genesis(context);
    const draft = terrainPortalDraft(head, {
      from: [metres(fields, "portal-from-x"), metres(fields, "portal-from-z")],
      to: [metres(fields, "portal-to-x"), metres(fields, "portal-to-z")],
      widthM: metres(fields, "portal-width"),
      headroomM: metres(fields, "portal-headroom"),
    });
    return review(context, canonicalJson({ ...draft, seed: context.seed }));
  },
  async open(source, controls, telemetry, signal) {
    const span = telemetry.start("player.static-surface.open");
    const sourceTrace = telemetry.inject(span),
      parent = telemetry.extract(sourceTrace);
    const observe = (phase: string) => telemetry.observe(phase, parent);
    let shown = false;
    try {
      const host = await installation.resolve(portalsModule);
      signal.throwIfAborted();
      const journal = await (async () => {
        if (source.kind === "restored") return source.journal;
        // Only the selected pack may link this session. Enumerating all layouts here would
        // load unrelated terrain and settlement solvers even for a single passage.
        const [{ WorldJournal }, { InstalledLayoutRegistry }, recipient] = await Promise.all([
          import("@scenurgy/world"),
          import("@scenurgy/generation"),
          host.terrainPortalCapability(),
        ]);
        const writer = new WorldJournal(await genesis(source.request), {
          instrumentation: { start: observe },
        });
        const service = new InstalledLayoutRegistry([recipient], {
          observe,
          ...(controls.trace && { trace: controls.trace }),
        });
        signal.throwIfAborted();
        const result = await service.handle(writer, source.request.command, signal);
        if (result.kind !== "Committed") {
          // Keep the coordinator's bounded reason for diagnostics. A geometric refusal is
          // not a transport failure; the uncommitted root is never returned or saved.
          const reason = result.kind === "Unresolved" ? result.reason : result.kind;
          span.setAttribute("scenurgy.generation.refusal", reason);
          throw new PlayerRefusal("Terrain passage was not committed (" + reason + ").");
        }
        if (result.outcome.hash !== source.request.hash)
          throw Error("The committed terrain passage did not match the reviewed request");
        return writer;
      })();
      // Fresh and resumed roots consume the identical retained placement. GPU activation
      // has no fresh World.Generate fallback when a recipe, frame, or geometry pin is stale.
      const portal = await host.restoreTerrainPortal(journal, signal);
      if (!portal) throw Error("Committed ground surface is not available");
      const asset = journal.read().asset(portal.owner);
      if (!asset) throw Error("Missing retained ground binding");
      signal.throwIfAborted();
      if (controls.inspect) {
        try {
          const report = inspectTerrainPortal(
            journal,
            portal,
            source.kind === "restored",
            source.kind === "fresh" ? source.request.ir?.constraints[0]?.id : undefined,
          );
          void Promise.resolve(report)
            .then(controls.inspect)
            .catch(() => {});
        } catch {
          // Inspection cannot retire the verified surface or its contact resources.
        }
      }
      const snapshot = journal.head();
      const [{ openStaticSurfaceView }, { createGroundedView }, { retainedStaticContactPin }] =
        await Promise.all([
          import("../../rendering/static-surfaces"),
          import("../grounded-view"),
          import("../../physics/static-contacts"),
        ]);
      const pin = retainedStaticContactPin(asset);
      const from = portal.actualPath.vertices[0],
        to = portal.actualPath.vertices[1];
      if (!from || !to) throw Error("Missing measured entrance path");
      const dx = to[0] - from[0],
        dz = to[1] - from[1],
        length = Math.hypot(dx, dz);
      if (!Number.isFinite(length) || !length) throw Error("Empty measured entrance path");
      // Choose the centreline half a metre inside the measured start so the full capsule
      // can fit when an approach starts exactly at the survey edge. Native reset remains decisive.
      const advance = Math.min(length / 2, 0.5);
      const current = () => journal.head() === snapshot && snapshot.revision === portal.revision;
      const [{ createPlayerSensor }, { validatePreparedAsset }] = await Promise.all([
        import("../perception/sensor"),
        import("@scenurgy/asset-sdk"),
      ]);
      signal.throwIfAborted();
      // This host commits one continuous surface. A new multi-finish provider
      // must preserve its triangle partition, never paint it with the first slot.
      const prepared = validatePreparedAsset(asset.recipe);
      const appearances = new Set(prepared.construction.slots.map((slot) => slot.appearance));
      const appearance = prepared.construction.slots[0]?.appearance;
      if (!appearance || appearances.size !== 1)
        throw Error("Expected a single bound ground finish");
      // Rendering needs the verified mesh and its bound finish immediately.
      // Walking does not need an optical roster, slot dictionary or compute
      // lease. Form those only for a live explicit observation, never on aim.
      const capture = () => {
        return createPlayerSensor(
          {
            stamp: {
              world: snapshot.world,
              timeline: snapshot.timeline,
              frame: portal.frame,
              worldRevision: snapshot.revision,
              tick: 0,
              snapshotEpoch: snapshot.writerEpoch,
            },
            covered: [{ min: host.portalScope.min, max: host.portalScope.max }],
            instances: [
              {
                id: portal.owner,
                pose: asset.pose,
                prepared,
                thinSheets: [],
                built: {
                  schemaVersion: 1,
                  recipe: asset.recipe.digest,
                  level: 0,
                  geometry: [portal.mesh.geometry],
                },
              },
            ],
          },
          new Map([[parseSymbol("rock:neutralStone", ""), "stone-colored surface"]]),
          current,
          telemetry,
          sourceTrace,
          signal,
        );
      };
      let sensor: ReturnType<typeof createPlayerSensor> | undefined;
      const walking = createGroundedView(
        {
          grant: {
            frame: portal.frame,
            epoch: snapshot.writerEpoch,
            tick: 0,
            covered: host.portalScope,
            pins: [pin],
          },
          candidates: [{ ...pin, collision: portal.mesh.collision }],
          witness: portal.witness,
          forward: [dx, dz],
          start: [
            from[0] + (advance * dx) / length,
            portal.metrics.floorMm / 1000 + 1,
            from[1] + (advance * dz) / length,
          ],
          // Only the headless adapter's exact three-event generation prefix establishes the
          // complete one-owner survey. A later revision could contain additional or moved solids.
          current,
          observeSight: (eye, live, request) => {
            if (signal.aborted || request.aborted) return Promise.resolve({ kind: "Cancelled" });
            if (!live() || !current()) return Promise.resolve({ kind: "Stale" });
            return (sensor ??= capture()).observe(eye, live, request);
          },
          ...(source.kind === "restored" && source.viewpoint && { saved: source.viewpoint }),
        },
        controls,
        signal,
        observe,
      );
      signal.throwIfAborted();
      // A rejected command or a missing retained cut must not acquire a display.
      const { canvas, status } = controls;
      const view = await openStaticSurfaceView(
        canvas,
        {
          frame: portal.frame,
          surfaces: [
            {
              id: portal.owner,
              frame: portal.frame,
              geometry: portal.mesh.geometry,
              construction: prepared.construction,
              appearance,
            },
          ],
        },
        {
          signal,
          observe,
          installInteraction: walking.install,
          camera: approachCamera(
            portal.placement.from,
            portal.placement.to,
            portal.metrics.floorMm / 1000,
            portal.metrics.clearWidthMm / 1000,
            portal.metrics.headroomMm / 1000,
          ),
        },
      );
      try {
        signal.throwIfAborted();
        const head = journal.head(),
          measured = view.report();
        // Native movement and rendered geometry publish their readiness independently.
        Object.assign(status.dataset, {
          view: "static-surfaces",
          worldId: head.world,
          timeline: head.timeline,
          worldRevision: String(head.revision),
          worldSeed: head.seed,
          worldSource: source.kind,
          witness: portal.witness,
          recipe: asset.recipe.digest,
          triangles: String(measured.triangles),
          visualReady: "true",
        });
        status.textContent =
          status.dataset.collisionReady === "true"
            ? "Terrain passage ready to explore."
            : "Terrain passage visible. Grounded walking is unavailable.";
        span.setAttribute("scenurgy.surface.triangles", measured.triangles);
        telemetry.log("debug", "player.static-surface.ready", span);
        shown = true;
        return {
          journal,
          flight: view.flight,
          viewpoint: walking.viewpoint,
          dispose() {
            sensor?.dispose();
            view.dispose();
          },
        };
      } catch (error) {
        view.dispose();
        throw error;
      }
    } finally {
      telemetry.finish(span, signal.aborted ? "cancelled" : shown ? "ok" : "error");
    }
  },
};

/** Trusted menu order is independent of the order in which modules were discovered. */
export const registration = { order: 20, capability: subtractiveGround };
