import {
  hasRegionalSequence,
  regionalSequenceCatalog,
} from "../../composition/site/regional-sequence-contract";
import {
  joinedFloorCatalog,
  loadJoinedFloor,
} from "../../composition/site/floor-recipient.edition";
import {
  joinedTabletopCatalog,
  loadJoinedTabletop,
} from "../../composition/site/tabletop-recipient.edition";
import type { JoinedFloorDisplayProof } from "../../composition/site/floor-recipient";
import { fittedHomeCatalog } from "../../composition/site/fitted-home.edition";
import { sidewalkFenceCatalog } from "../../composition/site/sidewalk-fixtures.edition";
import { regionalContinuationCatalog } from "../../composition/site/regional-continuation.edition";
import { scopedContinuationPreviewCatalog } from "../../composition/site/scoped-continuation.edition";
import {
  scopedRepeatWriteCatalog,
  scopedWindowWriteCatalog,
} from "../../composition/site/regional-window-write-contract";
import type {
  FlightRegionalAuthor,
  FlightRegionalBuilt,
} from "../../composition/site/flight-region-author";
import type { ScopedFlightWindowAuthor } from "../../composition/site/flight-window-release";
import { publishFlightRegionControl } from "../flight-region-control";
import { publishRetainedScout } from "../retained-scout-control";
import type { GroundViewpoint } from "@scenurgy/player-sdk";
import {
  bundledSite,
  densePageAuthorSite,
  mixedFrontageSite,
  retainedSites,
  siteForLock,
  installedSiteCompanion,
  routeCatalog,
  routeSite,
  roadPageCatalog,
  roadPageSite,
  layeredSite,
  layeredCatalog,
  walkNetworkCatalog,
  walkNetworkSite,
} from "../../composition/site-installation";
import {
  openVerifiedCompanion,
  type SiteCompanionReader,
} from "../../composition/site/companion-read";
import { installation } from "../../composition/installed-packs";
import {
  densePageAuthorCatalog,
  mixedFrontageCatalog,
} from "../../composition/site/dense-page.edition";
import { walkableRoomsCatalog } from "../../composition/site/walkable-rooms.edition";
import {
  bindImportedSitePorts,
  importedSiteSketch,
} from "../../composition/site/imported-sketches";
import { sampledRoomsCatalog } from "../../composition/site/sampled-rooms.edition";
import { gradeReplayCatalog } from "../../composition/site/grade-replay.edition";
import { nativeBridgeCatalog } from "../../composition/site/native-bridge.edition";
import { nativeConnectCatalog } from "../../composition/site/native-connect.edition";
import { siteModule } from "@scenurgy/settlement-pack/manifest";
import { canonicalJson, GenerationGateway, parseWorldSeed } from "@scenurgy/contracts";
import type { BoundedGraph, DurableId, GenerationDraft, GenerationIR } from "@scenurgy/contracts";
import { allocatePlayerDraft, playerGenesis, PlayerPlanningFault, requireField } from "./contract";
import type { InstalledLayoutRegistry as SessionRegistry } from "@scenurgy/generation";
import type { siteLayoutCapability } from "@scenurgy/settlement-pack/specialists";
import type { CourseReader } from "@scenurgy/settlement-pack/specialists/course";
import type {
  PlayerAmendment,
  PlayerCapability,
  PlayerDraftContext,
  PlayerRegistration,
  ReviewedPlayerRequest,
} from "./contract";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import type { SiteView } from "../../rendering/site";
import type { CommittedRoadDisplay } from "../../rendering/site/transport/committed-display";
import type { restoreRecordedGradeDisplay } from "../../rendering/site/transport/grade-display";
import type { NativeRouteAttachment } from "../../rendering/site/transport/native-connect-display";
import type { WorldJournal } from "@scenurgy/world";
import type { TraceCarrier } from "@scenurgy/telemetry";
import type { ComputePool } from "../../compute/compute-pool";
import type { openSpringSource } from "../../compute/site";
import { siteNavigation } from "../site-navigation";
import { linkedScopes, retainPopulationDependencies } from "../site-editor/linked-scopes";
import type { SiteSketch } from "@scenurgy/settlement-pack";
import { createSiteParameter } from "../site-editor";
import { sketchVocabulary } from "../site-editor/vocabulary";

/** A read-only receipt for this author, not a World writer ticket. The admission gate
 * retains its exact immutable catalog and genesis authority for the next comparison. */
interface SiteReview {
  readonly gate: GenerationGateway;
  readonly request: ReviewedPlayerRequest & { readonly ir: GenerationIR };
}

/** @param load - Trusted, immutable stock link selected before reading authored data.
 * @param expectedRevision - Explicit root-only header for an installed initial measurement.
 * @returns A complete authoring recipient. Form recovery, advanced edits and the prompt
 * must agree with re-admission even when loading a preset from the previous release. */
export function siteAuthoring(
  load: typeof bundledSite,
  expectedRevision?: 0,
): Pick<
  PlayerCapability,
  "parameters" | "genesis" | "admission" | "review" | "author" | "promptExtensions" | "editFields"
> {
  // Resolve lazily only once. A new optional registration is a new author;
  // an outstanding form cannot acquire different authority between reading
  // a prompt, publishing fields, compiling a draft and reviewing its hash.
  let selected: ReturnType<typeof bundledSite> | undefined;
  const edition = () => (selected ??= load());
  let cache: Promise<ReturnType<typeof sketchVocabulary>> | undefined;
  const vocabularyForEdition = () => (cache ??= edition().then(sketchVocabulary));
  const siteSketchParameter = createSiteParameter(vocabularyForEdition);
  // An omitted revision is a different intent, not shorthand for zero.
  // Reproduce the installed header in both compilation and lossless recovery.
  const withHeader = (draft: GenerationDraft) =>
    expectedRevision === undefined ? draft : { ...draft, expectedRevision };

  /** @param context - Host-selected new World address, never inferred from uploaded JSON. */
  async function genesis(context: PlayerDraftContext) {
    return playerGenesis(context, (await edition()).metadata.lock);
  }
  /** @param context - Independently retained lock and root grant for every input mode. */
  async function admission(context: PlayerDraftContext) {
    const { siteAuthority } = await import("@scenurgy/settlement-pack/specialists/input");
    const kit = await edition();
    const { metadata, usage } = kit;
    return {
      metadata,
      usage,
      authority: siteAuthority(playerGenesis(context, metadata.lock), kit),
      graphIssue(op: string, graph: BoundedGraph, strength: string, ownerType?: string) {
        const rows = kit.stock.rows.filter((r) => r.graphOperation === op);
        if (!rows.length) return;
        if (strength !== "hard") return "This component graph requires a hard requirement.";
        const eligible = rows.filter((r) => ownerType && metadata.isSubtype(r.type, ownerType));
        if (!eligible.length) return "Choose an object role compatible with this component graph.";
        // Several independent builders may admit the same operation. Only
        // unanimous refusal can prevent an edit, never a single preference.
        let first: string | undefined;
        for (const row of eligible) {
          const reason = row.graphIssue?.(graph);
          if (!reason) return;
          first ??= reason;
        }
        return first;
      },
    };
  }
  const issued = new WeakMap<ReviewedPlayerRequest, SiteReview>();
  /** @param context - Host grant. @param command - Exact submitted bytes.
   * @returns A detached proof bound to the snapshot, not the caller's object.
   * Freeze the nested address before the first await. The gateway already
   * deeply freezes the admitted IR, so an editor cannot change this receipt. */
  async function admitSource(
    context: PlayerDraftContext,
    command: string,
  ): Promise<SiteReview | undefined> {
    const snapshot = {
      seed: context.seed,
      identity: Object.freeze({
        world: context.identity.world,
        timeline: context.identity.timeline,
      }),
    };
    const { metadata, authority } = await admission(snapshot);
    const gate = new GenerationGateway(metadata, authority);
    const accepted = await gate.admit(command);
    if (
      accepted.kind !== "Admitted" ||
      (expectedRevision !== undefined && accepted.ir.expectedRevision !== expectedRevision)
    )
      return;
    return Object.freeze({
      gate,
      request: Object.freeze({ ...snapshot, command, hash: accepted.hash, ir: accepted.ir }),
    });
  }

  /** @param context - Host grant. @param command - Exact submitted bytes.
   * @returns The one immutable admission this author may reuse for field recovery. */
  async function review(context: PlayerDraftContext, command: string) {
    const admitted = await admitSource(context, command);
    if (!admitted) throw Error("Expected World.Generate");
    issued.set(admitted.request, admitted);
    return admitted.request;
  }

  /** @param source - Possibly copied, imported, foreign or edited data. @returns Its
   * checked original. Only the very object issued by this immutable edition can
   * reuse the receipt. A caller's hash or IR never authenticates a copy. */
  async function reviewedSource(source: ReviewedPlayerRequest) {
    const local = issued.get(source);
    if (local) return local;
    const hash = source.hash;
    const detached = await admitSource(source, source.command);
    return detached?.request.hash === hash ? detached : undefined;
  }

  /** @param link - A previously verified linked source and its exact authoring fence.
   * @returns A fresh, authenticated author. The additional layer never supplies a root,
   * world address, writer, frame or catalog lock, even when copied out of a preset. */
  const compile =
    (link?: {
      join(text: string): string;
      protect(sketch: SiteSketch): void;
    }): PlayerCapability["author"] =>
    async (seed, suffix, fields) => {
      const [{ siteDraft }, { readSiteSketch }, vocabulary] = await Promise.all([
        import("@scenurgy/settlement-pack/specialists/input"),
        import("../site-editor/read"),
        vocabularyForEdition(),
      ]);
      const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
      const sketch = readSiteSketch(requireField(fields, siteSketchParameter.id), vocabulary);
      link?.protect(sketch);
      const basic = canonicalJson(withHeader(siteDraft(await genesis(context), sketch)));
      return review(context, link ? link.join(basic) : basic);
    };

  return {
    parameters: [siteSketchParameter],
    async promptExtensions() {
      const [active, { installedSite, siteContext }, { promptExtensions }] = await Promise.all([
        edition(),
        import("@scenurgy/settlement-pack/specialists/input"),
        import("./prompt-extensions"),
      ]);
      return promptExtensions(
        active.metadata,
        (await installedSite()).metadata,
        siteContext.setting,
      );
    },
    editFields: {
      label: "Edit spatial sketch",
      async link(request) {
        const [
          { sketchCandidate },
          { siteDraft },
          { linkRequirements },
          checkedSource,
          vocabulary,
        ] = await Promise.all([
          import("../site-editor/from-command"),
          import("@scenurgy/settlement-pack/specialists/input"),
          import("@scenurgy/world-host/requirement-editor"),
          reviewedSource(request),
          vocabularyForEdition(),
        ]);
        if (!checkedSource) return;
        const { gate, request: original } = checkedSource;
        const head = await genesis(original);
        // Identify candidate ownership by asking the actual compiler, never by guessing
        // constraint ID prefixes. Even an extra supported operation can have its own ID.
        // Only this ownership probe may leave non-sketch geometry in the
        // raw layer. Rejoin and admit the entire original before activating fields.
        const first = sketchCandidate(original.command, vocabulary, "linkable-geometry");
        if (!first) return;
        const candidate = withHeader(siteDraft(head, first));
        const layer = linkRequirements(
          original.command,
          new Set(candidate.constraints.map((c) => c.id)),
          new Set(Object.keys(candidate.shapes ?? {})),
          retainPopulationDependencies,
        );
        if (!layer) return;
        const sketch = sketchCandidate(layer.candidate, vocabulary);
        if (!sketch) return;
        const rejoined = layer.join(
          canonicalJson({
            ...withHeader(siteDraft(head, sketch)),
            commandId: original.ir.commandId,
          }),
        );
        const checked = await gate.admit(rejoined);
        if (checked.kind !== "Admitted" || checked.hash !== original.hash) return;
        const linked = linkedScopes(layer.additional, sketch);
        return {
          fields: new Map([[siteSketchParameter.id, JSON.stringify(sketch)]]),
          parameters: [createSiteParameter(vocabularyForEdition, linked)],
          descriptors: layer.descriptors,
          author: compile({ join: layer.join, protect: linked.protectPopulations }),
        };
      },
      async recover(request) {
        const [{ sketchCandidate }, { siteDraft }, checkedSource, vocabulary] = await Promise.all([
          import("../site-editor/from-command"),
          import("@scenurgy/settlement-pack/specialists/input"),
          reviewedSource(request),
          vocabularyForEdition(),
        ]);
        if (!checkedSource) return undefined;
        const { gate, request: original } = checkedSource;
        const sketch = sketchCandidate(original.command, vocabulary);
        if (!sketch) return undefined;
        // The imported command ID belongs to the current authoring session. Match it solely
        // for this semantic comparison; generating from recovered fields allocates a fresh one.
        const roundtrip = await gate.admitDraft({
          ...withHeader(siteDraft(await genesis(original), sketch)),
          commandId: original.ir.commandId,
        });
        if (roundtrip.kind !== "Admitted" || roundtrip.hash !== original.hash) return undefined;
        return new Map([[siteSketchParameter.id, JSON.stringify(sketch)]]);
      },
    },
    genesis,
    admission,
    review,
    author: compile(),
  };
}
/** This adapter can only borrow the current viewport's worker queue. Closing
 * that viewport retires its approvals and every in-flight preparation. */
type LiveSiteAmendment = (
  journal: WorldJournal,
  worker: () => Pick<ComputePool, "submit">,
  trace: TraceCarrier,
  attachment?: "prefix" | "grade",
  gateway?: SessionRegistry,
  viewportLifetime?: AbortSignal,
) => Promise<PlayerAmendment | undefined>;

type CompanionLink = NonNullable<ReturnType<typeof installedSiteCompanion>>;
const retainedCompanions = new WeakMap<
  PlayerCapability,
  { readonly catalog: string; readonly load: CompanionLink }
>();

/** @param capability - Exact retained Player recipient selected by the normal registry.
 * @param journal - The cold World it will display. @param signal - Display lifetime.
 * @param options - Ordinary near geometry and course observation requirements.
 * @returns The same read used by Continue; no arbitrary root can acquire this view or a writer. */
export async function readPlayerSiteCompanions(
  capability: PlayerCapability,
  journal: WorldJournal,
  signal: AbortSignal,
  options: Parameters<SiteCompanionReader>[3] = {},
) {
  const toolLock =
    capability === regionalContinuationTool
      ? regionalContinuationCatalog
      : capability === regionalSequenceTool
        ? regionalSequenceCatalog
        : capability === scopedWindowReleaseTool
          ? scopedWindowWriteCatalog
          : capability === scopedRepeatReleaseTool
            ? scopedRepeatWriteCatalog
            : undefined;
  const continuation = toolLock && installedSiteCompanion(toolLock);
  const link = continuation
      ? { catalog: toolLock, load: continuation }
      : retainedCompanions.get(capability),
    head = journal.head();
  if (
    !link ||
    !head.parent ||
    head.catalog !== link.catalog ||
    link.load !== installedSiteCompanion(head.catalog)
  )
    return;
  return projectPlayerCompanions(journal, link.load, signal, options);
}

type CompanionRead = (
  journal: WorldJournal,
  signal: AbortSignal,
  options: Parameters<SiteCompanionReader>[3],
) => ReturnType<SiteCompanionReader>;

async function projectPlayerCompanions(
  journal: WorldJournal,
  load: CompanionLink,
  signal: AbortSignal,
  options: Parameters<SiteCompanionReader>[3],
) {
  const lock = journal.head().catalog;
  if (load !== installedSiteCompanion(lock)) return;
  const [kit, reader] = await Promise.all([siteForLock(lock), load()]);
  return openVerifiedCompanion(journal, kit, reader, signal, options);
}

type SiteViewportOptions = {
  readonly siteLayout?: typeof siteLayoutCapability;
  readonly committedRoad?: CommittedRoadDisplay;
  readonly liveAmendment?: LiveSiteAmendment;
  readonly retained?: (
    ...args: Parameters<typeof restoreRecordedGradeDisplay>
  ) => Promise<Awaited<ReturnType<typeof restoreRecordedGradeDisplay>> | NativeRouteAttachment>;
  readonly retainedFault?: string;
  readonly joinedFloor?: {
    readonly read: (
      journal: WorldJournal,
      signal: AbortSignal,
      readback: {
        readonly detail: "near";
        readonly maxBytes: number;
        readonly signal: AbortSignal;
      },
    ) => Promise<JoinedFloorDisplayProof>;
    readonly current: (proof: JoinedFloorDisplayProof) => boolean;
  };
  readonly companions?: true | CompanionRead;
};

/** Common viewport for the projected near stock. Its private readback hook
 * carries no new World authoring or amendment authority. */
const sitePresentation: {
  open(
    this: PlayerCapability,
    ...args: [...Parameters<PlayerCapability["open"]>, options?: SiteViewportOptions]
  ): ReturnType<PlayerCapability["open"]>;
} = {
  async open(
    source,
    { canvas, step, status, inspect, trace: reportDecision },
    telemetry,
    signal,
    {
      committedRoad,
      liveAmendment,
      retained,
      retainedFault,
      siteLayout,
      companions,
      joinedFloor,
    } = {},
  ) {
    const span = telemetry.start("player.site.open"),
      trace = telemetry.inject(span);
    const parent = telemetry.extract(trace),
      observe = (name: string) => telemetry.observe(name, parent);
    let ready = false,
      released = false;
    let view: SiteView | undefined;
    let releaseActive: (() => void) | undefined;
    let releaseReview: (() => void) | undefined;
    let releaseInitial: (() => void) | undefined;
    let spring: ReturnType<typeof openSpringSource>;
    let navigation: ReturnType<typeof siteNavigation> | undefined;
    let authoredBookmark:
      | { readonly revision: number; readonly value: GroundViewpoint }
      | undefined;
    // An approved amendment retires one display, not the whole route. Remove listeners
    // on the shared canvas and step button before a replacement takes possession.
    const controls = new AbortController();
    let gateway: SessionRegistry | undefined;
    const dispose = () => {
      if (released) return;
      released = true;
      signal.removeEventListener("abort", dispose);
      controls.abort();
      spring?.dispose();
      navigation?.dispose();
      releaseReview?.();
      view?.dispose();
      releaseInitial?.();
      releaseActive?.();
    };
    try {
      const root =
        source.kind === "restored" ? source.journal.head() : await this.genesis(source.request);
      if (source.kind === "restored") {
        // Both archive forks and live redisplay must link the exact reader edition.
        // Recovering the catalog never changes the existing head or writer epoch.
        const expected = await this.genesis({
          seed: root.seed,
          identity: {
            world: root.world,
            timeline: root.timeline,
          },
        });
        if (expected.catalog !== root.catalog) throw Error("Foreign site projection");
      }
      const [host, compute, worker, { WorldJournal }, kit] = await Promise.all([
        installation.resolve(siteModule),
        import("../../compute/compute-browser"),
        import("../../compute/site"),
        import("@scenurgy/world"),
        siteForLock(root.catalog),
      ]);
      signal.throwIfAborted();
      spring = worker.openSpringSource(kit, root.catalog, signal);
      // All browser editions use the same bounded ledger. Initial and live
      // readback have separate lifetimes; a retained pin never grants new work.
      let initial: ReturnType<typeof compute.acquireBrowserCompute> | undefined =
        compute.acquireBrowserCompute(signal);
      releaseInitial = initial.release;
      let active: ReturnType<typeof compute.acquireBrowserCompute> | undefined;
      const activeCompute = () => {
        if (released) throw new DOMException("Site display has been released", "AbortError");
        if (!active) {
          active = compute.acquireBrowserCompute(signal);
          releaseActive = active.release;
        }
        return active.port;
      };
      const preparation = () => ({ prepareAfterAdmission: initial?.port ?? activeCompute() });
      signal.addEventListener("abort", dispose, { once: true });
      const journal =
        source.kind === "restored"
          ? source.journal
          : new WorldJournal(root, {
              instrumentation: { start: observe },
            });
      // An ordinary Site never imports the prepublication native adapter.
      // Even within the opt-in edition only an explicit hard journey asks for
      // a challenge. Each verification gets an independent disposable lease.
      const course: CourseReader | undefined = kit.promenades
        ? async (job, stop) => {
            const { inspectCourse } = await import("../../rendering/site/inspect-course");
            return inspectCourse(preparation(), telemetry, trace)(job, stop);
          }
        : undefined;
      let evidence: GenerationEvidence | undefined;
      const collect =
        inspect &&
        ((value: GenerationEvidence) => {
          evidence = value;
        });
      let diagnostic = "";
      const ownsWriter =
        !retained &&
        !companions &&
        !joinedFloor &&
        (source.kind === "fresh" ||
          (source.continueLiveEdits === true && !source.journal.head().parent));
      if (ownsWriter) {
        // Link the same recipient without altering the journal or writer epoch.
        // A later amendment does not inherit the short-lived initial compute loan.
        const [{ InstalledLayoutRegistry }, importedPorts] = await Promise.all([
          import("@scenurgy/generation"),
          bindImportedSitePorts(importedSiteSketch(root.catalog), journal, {
            pool: () => preparation().prepareAfterAdmission,
            telemetry,
            trace,
          }),
        ]);
        signal.throwIfAborted();
        const link = (siteLayout ?? host.siteLayoutCapability)(
          kit,
          async (request, stop, observation) => {
            // This host's only occupied action authorizes one additional parcel.
            // Never quietly grant several fresh companions for the price of one review.
            if (observation && request.items.length !== observation.plan.placed.length + 1)
              return {
                kind: "Unresolved",
                reason: "Unsupported",
                detail: "The addition would need more than one new parcel.",
              };
            const result = await worker.planSite(
              preparation(),
              request,
              telemetry,
              trace,
              stop,
              observation,
              kit.metadata.lock,
              spring?.receiver ??
                (worker.installedBlockStreets(kit, kit.metadata.lock) ? kit : undefined),
            );
            if (result.kind === "Unresolved") diagnostic = result.detail.slice(0, 224);
            return result;
          },
          {
            ...(course && { course }),
            ...(collect && { inspect: collect }),
            ...importedPorts,
          },
        );
        gateway = new InstalledLayoutRegistry([link], {
          observe,
          ...(reportDecision && { trace: reportDecision }),
        });
      }
      if (source.kind === "fresh") {
        if (!gateway) throw Error("Missing active generation recipient");
        const result = await gateway.handle(journal, source.request.command, signal);
        signal.throwIfAborted();
        if (result.kind !== "Committed") {
          const reason = result.kind === "Unresolved" ? result.reason : result.kind;
          span.setAttribute("scenurgy.site.refusal", reason);
          throw new PlayerPlanningFault(
            "World generation stopped (" +
              reason +
              ")." +
              (diagnostic
                ? " Last placement check: " + diagnostic
                : " Review the goals, pins and relationships."),
          );
        }
        if (result.outcome.hash !== source.request.hash)
          throw Error("Site commitment differs from the reviewed request");
      }
      // New and restored Worlds read the same retained witness. Camera interaction never
      // regenerates the committed plan or admits authoring data from an archive as a writer.
      const readback =
        spring || retained
          ? undefined
          : ({ detail: "near", maxBytes: worker.siteOutputBytes, signal } as const);
      const courseOption = course ? { read: course, signal } : undefined;
      const repeatWriter = this === scopedRepeatReleaseTool;
      const scopedWriter = this === scopedWindowReleaseTool || repeatWriter;
      const regionalArchive =
        (this === regionalContinuationTool || scopedWriter) &&
        source.kind === "restored" &&
        !!journal.head().parent;
      let companion;
      if (companions || regionalArchive) {
        try {
          const options = {
            ...(courseOption && { course: courseOption }),
            ...(readback && { readback }),
            services: { pool: preparation(), telemetry, trace },
          };
          companion = await (typeof companions === "function"
            ? companions(journal, signal, options)
            : readPlayerSiteCompanions(this, journal, signal, options));
        } catch (error) {
          signal.throwIfAborted();
          if (!regionalArchive || !(error instanceof Error)) throw error;
          // This edition can also hold an untouched survey or an unapplied
          // reservation. Never hide its ordinary terrain or show a half pair.
          telemetry.log("debug", "player.site.regional.compact_pair_refused", span);
        }
      }
      if (companions && !companion)
        throw new PlayerPlanningFault(
          "The saved Site and its placed stock could not be completely verified.",
        );
      // The post-birth joined reader verifies the actual complete before-Site
      // and the incoming support edge. The ordinary Site reader must never
      // be asked to drop that edge or accept a different independent actor.
      const floorActor = joinedFloor
        ? await joinedFloor.read(journal, controls.signal, {
            detail: "near",
            maxBytes: worker.siteOutputBytes,
            signal: controls.signal,
          })
        : undefined;
      const recovered =
        floorActor?.site ??
        companion?.site ??
        (await host.restoreSite(
          journal,
          evidence ? undefined : collect,
          kit,
          courseOption,
          readback,
        ));
      signal.throwIfAborted();
      // A verified signed projection detaches its plan. Use this same
      // immutable pair for the near walker and later signed handoffs.
      const { decisions, edges } = recovered;
      const { request, plan } = spring?.project(recovered.request, recovered.plan) ?? recovered;
      if (evidence && inspect) {
        // An inspection panel cannot interrupt materialization of the verified World.
        void Promise.resolve(evidence)
          .then(inspect)
          .catch(() => {});
      }
      const attachment = await retained?.(journal, kit, plan, signal);
      if (retained && !attachment)
        throw new PlayerPlanningFault(
          retainedFault ?? "The saved road grade could not be completely verified.",
        );
      const nativeAttachment = attachment?.kind === "native-route" ? attachment : undefined;
      const geometry =
        attachment?.geometry ??
        (await worker.materializeSite(
          preparation(),
          request,
          plan,
          telemetry,
          trace,
          floorActor ? controls.signal : signal,
          "near",
          kit.metadata.lock,
          spring?.receiver,
          recovered.readback,
        ));
      // The materializer has finished its independent terminal readback. A
      // no-longer-needed initial loan must not survive render or later flight.
      initial = undefined;
      releaseInitial();
      releaseInitial = undefined;
      const opticalOnly = !!(committedRoad || attachment || floorActor);
      const amendment = liveAmendment
        ? await liveAmendment(
            journal,
            activeCompute,
            trace,
            attachment?.kind === "native-route" ? undefined : attachment?.kind,
            gateway,
            controls.signal,
          )
        : gateway && !opticalOnly && kit.metadata.lock === (await bundledSite()).metadata.lock
          ? (await import("../site-editor/addition")).siteAddition(
              journal,
              kit,
              request,
              plan,
              gateway,
              signal,
            )
          : undefined;
      const { openSiteView } = await import("../../rendering/site");
      signal.throwIfAborted();
      const bound = journal.head();
      const display = await openSiteView(canvas, geometry, {
        ...(committedRoad && { committedRoad }),
        ...(attachment && { retainedCurrent: attachment.current }),
        ...(floorActor &&
          joinedFloor && {
            retainedCurrent: () => joinedFloor.current(floorActor),
            floorActor,
          }),
        ...(!attachment &&
          !floorActor && {
            frontier: {
              // A build host may evaluate optical cuts without changing any
              // request, installation lock, saved viewpoint or collision source.
              rasterCuts: import.meta.env["VITE_SITE_RASTER_CUTS"] === "1",
              kit,
              telemetry,
              trace,
              status,
              borrowFrontier: compute.acquireBrowserCompute,
              catalog: kit.metadata.lock,
              seed: String(bound.seed),
              request,
              ...(companion && { companions: companion }),
              ...(source.kind === "restored" && source.viewpoint && { saved: source.viewpoint }),
              current() {
                if (released || signal.aborted || (spring && !spring.current())) return false;
                const h = journal.head();
                return (
                  h.world === bound.world &&
                  h.timeline === bound.timeline &&
                  h.catalog === bound.catalog &&
                  h.revision === bound.revision &&
                  h.writerEpoch === bound.writerEpoch
                );
              },
            },
          }),
        signal,
        seed: journal.head().seed,
        plan,
        stock: kit.stock,
        observe,
        onPick: (part, point) => {
          navigation?.pick(
            part,
            part && point ? nativeAttachment?.contact(part, point) : undefined,
          );
        },
      });
      // A renderer can finish while its outer attempt is retiring. Claim or dispose that
      // lease before exposing the UI; an earlier abort already released the worker.
      if (signal.aborted) {
        display.dispose();
        signal.throwIfAborted();
      }
      if (floorActor && joinedFloor && !joinedFloor.current(floorActor)) {
        display.dispose();
        throw new PlayerPlanningFault("The verified furnishing is no longer current.");
      }
      if (attachment && !attachment.current()) {
        display.dispose();
        throw new PlayerPlanningFault(
          nativeAttachment
            ? "The saved native road is no longer current."
            : "The saved road grade is no longer current.",
        );
      }
      view = display;
      navigation = siteNavigation(
        display,
        { status, step, canvas },
        plan,
        controls.signal,
        decisions,
        edges,
        request,
        !opticalOnly,
        floorActor && {
          actor: floorActor.asset.owner,
          edge: floorActor.edge,
          contacts: floorActor.contacts,
        },
      );
      if (floorActor) display.frame(floorActor.asset.owner);
      const legacyRegionAuthor = kit.metadata.lock === regionalContinuationCatalog;
      const sequenceRegionAuthor = hasRegionalSequence(kit.metadata);
      if (
        (legacyRegionAuthor ||
          sequenceRegionAuthor ||
          (scopedWriter && ownsWriter) ||
          kit.metadata.lock === scopedContinuationPreviewCatalog) &&
        !opticalOnly
      ) {
        const [{ centeredSiteClaimChart }, { regionAtSiteCamera }] = await Promise.all([
          import("@scenurgy/settlement-pack/frontier"),
          import("@scenurgy/settlement-pack/specialists"),
        ]);
        const chart = centeredSiteClaimChart(plan);
        // The scoped preview shares this button, not the original live author port.
        const allowAuthor =
          (legacyRegionAuthor || sequenceRegionAuthor) &&
          ownsWriter &&
          !journal.head().parent &&
          !!chart;
        let author: FlightRegionalAuthor | undefined;
        let scoped: ScopedFlightWindowAuthor | undefined;
        const allowScoped = scopedWriter && ownsWriter && !!chart;
        const services = (trace: TraceCarrier) => ({
          pool: { prepareAfterAdmission: activeCompute() },
          telemetry,
          trace,
        });
        const withdrawn = { kind: "Unresolved", reason: "Stale" } as const;
        const advertise = (revision: number, description: string) => {
          if (controls.signal.aborted) return;
          status.dataset.worldRevision = String(revision);
          status.textContent = description;
        };
        /** Update only the bookmark, not the earlier displayed survey. */
        const rememberRegion = async (accepted: FlightRegionalBuilt) => {
          try {
            const { regionalFlightBookmark } = await import("../../rendering/site/frontier-range");
            const value = await regionalFlightBookmark(
              kit.metadata.lock,
              journal.head().seed,
              request,
              plan,
              accepted.focus,
              journal.read().asset(accepted.dwelling)?.pose.position,
            );
            if (value && !controls.signal.aborted && journal.head().revision === accepted.revision)
              authoredBookmark = { revision: accepted.revision, value };
          } catch {
            // A presentation-only camera preference cannot undo a durable pair.
          }
          const bookmarkReady = authoredBookmark?.revision === accepted.revision;
          advertise(
            accepted.revision,
            bookmarkReady
              ? "Regional pair recorded. Save checkpoint, then Continue and use Free flight → G to view it."
              : "Regional pair recorded. This view shows the earlier survey; save a checkpoint to keep the new revision.",
          );
          return bookmarkReady;
        };
        const actions: FlightRegionalAuthor = {
          current: (receipt, eye) => author?.current(receipt, eye) ?? false,
          async reserve(receipt, eye, attempt) {
            const accepted = await author?.reserve(
              receipt,
              eye,
              AbortSignal.any([attempt, controls.signal]),
            );
            if (accepted?.kind === "Held")
              advertise(
                accepted.revision,
                "Regional land reserved. No new assets have been placed.",
              );
            if (accepted?.kind === "Recorded")
              advertise(
                accepted.revision,
                "Regional command recorded, but its result could not be reopened in this view.",
              );
            return accepted ?? withdrawn;
          },
          ...(allowAuthor && {
            async renew(receipt, eye, attempt) {
              return (
                (await author?.renew?.(
                  receipt,
                  eye,
                  AbortSignal.any([attempt, controls.signal]),
                )) ?? withdrawn
              );
            },
          }),
          async build(receipt, eye, attempt) {
            const accepted = await author?.build(
              receipt,
              eye,
              AbortSignal.any([attempt, controls.signal]),
            );
            if (accepted?.kind === "Built" && accepted.sequence === "review-another") {
              advertise(
                accepted.revision,
                "First regional pair recorded. Stay in this live World and review a different authorized region. This viewport still shows the earlier survey.",
              );
            } else if (accepted?.kind === "Built") await rememberRegion(accepted);
            if (accepted?.kind === "Recorded")
              advertise(
                accepted.revision,
                "Regional command recorded, but its result could not be reopened in this view.",
              );
            if (
              accepted?.kind === "Built" &&
              (accepted.sequence === "reopen" || (repeatWriter && !accepted.sequence)) &&
              authoredBookmark?.revision === accepted.revision
            )
              return { ...accepted, bookmarkReady: true };
            return accepted ?? withdrawn;
          },
        };
        releaseReview = publishFlightRegionControl(display.flight, {
          ...(chart && { positionKey: (eye) => regionAtSiteCamera(chart, eye)?.join(":") }),
          ...((allowAuthor || (allowScoped && repeatWriter)) && { author: actions }),
          ...(allowScoped &&
            !repeatWriter && {
              release: {
                current: (approval, eye) => scoped?.current(approval, eye) ?? false,
                async approve(approval, eye, attempt) {
                  const accepted = await scoped?.approve(
                    approval,
                    eye,
                    AbortSignal.any([attempt, controls.signal]),
                  );
                  if (accepted?.kind === "Built" && (await rememberRegion(accepted)))
                    return { ...accepted, bookmarkReady: true };
                  if (accepted?.kind === "Reserved")
                    advertise(
                      accepted.revision,
                      "Regional land remains reserved; no road or building was placed.",
                    );
                  if (accepted?.kind === "Recorded")
                    advertise(
                      accepted.revision,
                      "Regional build recorded, but its result could not be reopened in this view.",
                    );
                  return accepted ?? withdrawn;
                },
              },
            }),
          async review(eye, attempt) {
            const lifetime = AbortSignal.any([attempt, controls.signal]);
            const review = telemetry.start("player.site.review-region", {}, parent);
            try {
              let result;
              if (allowScoped) {
                const { createScopedFlightWindowAuthor } = await import(
                  "../../composition/site/flight-window-release"
                );
                lifetime.throwIfAborted();
                scoped ??= createScopedFlightWindowAuthor(
                  journal,
                  kit,
                  chart,
                  () => services(trace),
                  () => !controls.signal.aborted,
                );
                if (repeatWriter) author = scoped?.author;
                result = (await scoped?.review(eye, lifetime)) ?? {
                  kind: "Refused" as const,
                  reason: "Stale",
                };
              } else {
                const { reviewSavedFlightRegion } = await import(
                  "../../composition/site/flight-region-review"
                );
                result = await reviewSavedFlightRegion(
                  journal,
                  kit,
                  eye,
                  () => services(telemetry.inject(review)),
                  lifetime,
                );
              }
              if (result.kind === "Qualified" && allowAuthor && !author && !lifetime.aborted) {
                const { createFlightRegionalAuthor } = await import(
                  "../../composition/site/flight-region-author"
                );
                lifetime.throwIfAborted();
                author = createFlightRegionalAuthor(journal, kit, () => services(trace));
              }
              review.setAttribute("scenurgy.site.region_review", result.kind);
              telemetry.finish(review, "ok");
              return result;
            } catch (error) {
              telemetry.finish(review, lifetime.aborted ? "cancelled" : "error");
              throw error;
            }
          },
        });
      }
      const actions = step.parentElement;
      if (
        this.id === "site" &&
        actions &&
        !opticalOnly &&
        plan.rivers.length &&
        !plan.placed.length &&
        !plan.districts?.length
      ) {
        // Merely displaying a river adds a closed-by-default tool,
        // not a new requirement, permit, planning job or worker loan.
        void import("../site-discovery-preview")
          .then(({ bindSiteDiscoveryPreview }) => {
            if (!controls.signal.aborted)
              bindSiteDiscoveryPreview(
                journal,
                actions,
                canvas,
                controls.signal,
                async (intent, hash, recipe, stop, current) => {
                  const loan = compute.acquireBrowserCompute(stop);
                  try {
                    return await worker.previewRegionalCrossing(
                      { prepareAfterAdmission: loan.port },
                      { request, plan, kit, recipe },
                      intent,
                      hash,
                      telemetry,
                      trace,
                      stop,
                      current,
                    );
                  } finally {
                    loan.release();
                  }
                },
              );
          })
          .catch(() => {});
      }
      const head = journal.head();
      Object.assign(status.dataset, {
        worldId: head.world,
        timeline: head.timeline,
        worldRevision: String(head.revision),
        worldSeed: head.seed,
        worldSource: source.kind,
        view: "perspective",
        visualReady: "true",
        collisionReady: "false",
        pieces: String(plan.placed.length + (floorActor ? 1 : 0)),
        draws: String(display.stats.draws),
        triangles: String(display.stats.triangles),
      });
      const local =
        String(plan.placed.length) +
        (plan.placed.length === 1 ? " object ready" : " objects ready");
      // Planned districts are durable recipes. Their visuals and contacts
      // arrive only in the streamed window; do not count them as ready here.
      const planned = plan.districts?.length ?? 0;
      const approaches = plan.feeders?.length ?? 0;
      if (attachment) status.dataset.roadAttachment = attachment.kind;
      const regionalRoster = regionalArchive || (companions && hasRegionalSequence(kit.metadata));
      const regionalOwners =
        regionalRoster && companion
          ? new Set(companion.members.map(({ asset }) => asset.owner)).size
          : undefined;
      if (companion)
        status.dataset.companionOwners = String(regionalOwners ?? companion.members.length);
      else delete status.dataset.companionOwners;
      status.textContent = attachment
        ? attachment.kind === "grade"
          ? "Verified road grade · Visual inspection only."
          : attachment.kind === "native-route"
            ? attachment.description + " · Select a piece to inspect its solid surface."
            : "Verified terminal and landing · Visual inspection only."
        : committedRoad
          ? "Published crossing · Visual inspection only."
          : planned
            ? (plan.placed.length ? local : "Survey ready") +
              " · " +
              String(planned) +
              (planned === 1 ? " plot" : " plots") +
              " planned beyond the map." +
              (approaches
                ? " " +
                  String(approaches) +
                  (approaches === 1 ? " approach" : " approaches") +
                  " routed automatically."
                : "") +
              " Open Free flight and press G to explore."
            : local;
      if (floorActor) {
        status.textContent =
          "Joined furnishing · " +
          String(floorActor.contacts.length) +
          " verified support contacts · Visual inspection only. Collision is not active.";
        status.dataset.joinedFloorOwner = floorActor.asset.owner;
        status.dataset.joinedFloorDonor = floorActor.edge.from;
        status.dataset.joinedFloorContacts = String(floorActor.contacts.length);
      } else {
        delete status.dataset.joinedFloorOwner;
        delete status.dataset.joinedFloorDonor;
        delete status.dataset.joinedFloorContacts;
      }
      if (companion?.members.length)
        status.textContent +=
          " · " +
          String(regionalOwners ?? companion.members.length) +
          " verified placed objects in signed pages.";
      if (regionalOwners && regionalRoster && source.kind === "restored" && source.viewpoint)
        status.textContent += " Free flight → G opens the bookmarked region.";
      if (scopedWriter && regionalArchive && !companion)
        status.textContent += " · No additional verified regional construction in this view.";
      if (planned) span.setAttribute("scenurgy.site.plots", planned);
      span.setAttribute("scenurgy.site.instances", plan.placed.length);
      telemetry.log("debug", "player.site.ready", span);
      ready = true;
      const presented = {
        journal,
        ...(amendment && { amendment }),
        dispose,
        ...(!opticalOnly && {
          flight: display.flight,
          viewpoint: () =>
            authoredBookmark?.revision === journal.head().revision
              ? authoredBookmark.value
              : display.viewpoint?.(),
        }),
      };
      if (this === site && source.kind === "restored" && !ownsWriter && !opticalOnly)
        publishRetainedScout(presented, kit, controls.signal, () => ({
          pool: { prepareAfterAdmission: activeCompute() },
          telemetry,
          trace,
        }));
      return presented;
    } finally {
      if (!ready) dispose();
      telemetry.finish(span, signal.aborted ? "cancelled" : ready ? "ok" : "error");
    }
  },
};

/** One projection serves the installed site vocabulary, irrespective of examples, object
 * names or counts. Only the host interprets goals and commits the jointly verified result. */
export const site: PlayerCapability = {
  id: "site",
  title: "World composer",
  viewportLabel: "Generated site",
  promptHint:
    "Terrain, buildings, services and routes. Hard form; catalog for preferences, graphs and more.",
  requirementsHint: "Choose the goals, landscape and spatial relationships for this world.",
  cameraHint:
    "Drag to orbit, scroll or pinch to zoom, and select a part to inspect it. Choose Walk on ground to explore on foot.",
  ...siteAuthoring(bundledSite),
  open(...args) {
    return sitePresentation.open.call(this, ...args);
  },
};

const regionalContinuationTool: PlayerCapability = {
  ...site,
  ...siteAuthoring(() => siteForLock(regionalContinuationCatalog)),
  requirementsHint:
    "Save an explicit continuation rule in Director JSON, then review one region in free flight. An eligible raised result can be reserved and built with separate approvals.",
  promptHint:
    "Use continuation:region with a centered metric volume covering whole 16×16-station regions, abstract frontage type, plot and floor ranges, and pavement width in mm. Optional continuation:retaining supplies road and lot exposure/burial mm and walking grade in per mille. Leave plots and roads to the engine.",
};

/** The opt-in writer is the same Composer and Flight panel, not another
 * registration for existing saves. Continue never inherits root authoring. */
const regionalSequenceTool: PlayerCapability = {
  ...site,
  ...siteAuthoring(() => siteForLock(regionalSequenceCatalog)),
  requirementsHint:
    "Author a saved continuation rule. In this experimental edition, separately review, reserve and build up to two disjoint regions before leaving the live World.",
  promptHint:
    "Use continuation:region for the broad scope and continuation:retaining for separate grade and bearing limits. Both builds must fit the saved original scope and have disjoint reservations. Continue is read-only.",
  open(source, controls, telemetry, signal) {
    if (source.kind === "restored" && source.continueLiveEdits)
      throw new PlayerPlanningFault("The two-region checkpoint has no live writer.");
    const completeSequence = source.kind === "restored" && source.journal.head().revision >= 5;
    return sitePresentation.open.call(
      this,
      source,
      controls,
      telemetry,
      signal,
      completeSequence ? { companions: true } : undefined,
    );
  },
};

/** The sparse writer is explicit and one-shot. Continue reuses the normal
 * cold native companion but does not reinstate this tool's live authority. */
const scopedWindowReleaseTool: PlayerCapability = {
  ...site,
  ...siteAuthoring(() => siteForLock(scopedWindowWriteCatalog)),
  requirementsHint:
    "Author one scoped Director continuation and retaining limits. Review a far crossing, then explicitly approve its land reservation and one raised road with one building.",
  promptHint:
    "Use continuation:region for a coarse scope and optional continuation:override for distinct inner scopes. Use continuation:retaining to permit a supported road and dwelling; leave their positions to the engine. Continue is read-only.",
  open(source, controls, telemetry, signal) {
    if (source.kind === "restored" && (source.continueLiveEdits || !source.journal.head().parent))
      throw new PlayerPlanningFault("This regional checkpoint only has a read-only receiver.");
    return sitePresentation.open.call(this, source, controls, telemetry, signal);
  },
};

/** Exact imported-only recipient, with no default/menu activation. Review
 * addresses one region; Reserve and Build are distinct live World actions. */
const scopedRepeatReleaseTool: PlayerCapability = {
  ...site,
  ...siteAuthoring(() => siteForLock(scopedRepeatWriteCatalog)),
  requirementsHint:
    "Import an exact scoped charter and release budget. In free flight, separately review, reserve and build each qualifying region; Continue is read-only.",
  promptHint:
    "Use continuation:region for the broad scope, continuation:override for independently bounded scopes, continuation:retaining for bearing limits and continuation:releaseBudget for at most two approved edges. Do not give road or plot coordinates.",
  open(source, controls, telemetry, signal) {
    if (source.kind === "restored" && (source.continueLiveEdits || !source.journal.head().parent))
      throw new PlayerPlanningFault("This regional checkpoint only has a read-only receiver.");
    // The linked sketch may wrap this recipient with another form author.
    // It still opens in the same exact release edition, not the default Site.
    return sitePresentation.open.call(scopedRepeatReleaseTool, source, controls, telemetry, signal);
  },
};

/** @param journal - Cold archive fork at its admission head. @param signal - Closed with the view.
 * @returns No overlay for an original survey, or one complete, independently recovered group.
 * The append is only a selector: neither its member list nor its geometry can certify display. */
async function readCommittedRoad(journal: WorldJournal, signal: AbortSignal) {
  const { head, view } = journal.snapshot();
  const [{ siteRoot }, { roadChoiceAppendix }, { roadStockSymbols }] = await Promise.all([
    import("@scenurgy/settlement-pack"),
    import("../../rendering/site/transport/publication"),
    import("@scenurgy/settlement-pack/transport/road-stock"),
  ]);
  const check = () => {
    signal.throwIfAborted();
    if (journal.head() !== head || journal.read() !== view) throw Error("Expired road survey");
  };
  const refuse = () =>
    new PlayerPlanningFault("The saved road crossing could not be completely verified.");
  check();
  const roots = view.byType(siteRoot, undefined, 2);
  const surface = roots[0];
  if (roots.length !== 1 || surface?.status !== "live") throw refuse();
  const appendix = view.lastConstraint(surface.id, roadChoiceAppendix);
  if (!appendix) {
    // A truncated or foreign durable group cannot masquerade as bare terrain.
    if (
      roadStockSymbols.some(
        (symbol) => symbol.kind === "type" && view.byType(symbol.id, undefined, 1).length,
      )
    )
      throw refuse();
    return;
  }

  // Receipt-only commands can advance the current cursor without changing the
  // World revision. The selector must use the append's original terminal.
  const batch = journal.batchAtRevision(appendix.revision);
  if (!batch) throw refuse();
  const id = batch.outcome.commandId;
  const terminal =
    batch.timeline === head.timeline
      ? journal.receipt(id)
      : journal.inheritedReceipt(batch.timeline, id);
  if (terminal?.kind !== "Committed" || terminal.outcome.hash !== appendix.intent) throw refuse();
  const [{ restoreInstalledRoadCrossing }, kit] = await Promise.all([
    import("../../composition/transport/road-crossing"),
    siteForLock(head.catalog),
  ]);
  check();
  const group = await restoreInstalledRoadCrossing(
    journal,
    {
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      owner: surface.id,
      revision: appendix.revision,
      commandCursor: terminal.cursor,
    },
    signal,
  );
  check();
  if (group.kind !== "Ready") throw refuse();

  // The viewport currently holds one signed page. Certify complete coverage
  // against the installed provider's indexed output types, not a count of three
  // parts or member IDs asserted by the archive. Reject extra or historical
  // members rather than presenting a partial World as an intact crossing.
  const mounted = new Set(group.stock.map(({ owner }) => owner));
  for (const symbol of roadStockSymbols) {
    if (symbol.kind !== "type") continue;
    for (const row of view.byType(symbol.id, undefined, mounted.size + 1)) {
      if (row.status !== "live" || !mounted.delete(row.id)) throw refuse();
    }
  }
  if (mounted.size) throw refuse();
  return { journal, kit, group } satisfies CommittedRoadDisplay;
}

// Identity of the exact root and outer Player session that originated it. A
// caller cannot bring an arbitrary old root to the live redisplay flag and
// thereby acquire a transport writer.
const liveRoadSurveys = new WeakMap<WorldJournal, AbortSignal>();

/** The exact opt-in survey is an ordinary creator on a new route, and only
 * a stock reader on a cold checkpoint fork. Neither capability is inherited
 * by Standard or by a World restored under another catalog. */
const roadSurvey: PlayerCapability = {
  ...site,
  ...siteAuthoring(roadPageSite),
  title: "Signed road survey",
  requirementsHint:
    "Draw a boundary road, then review one optional upper crossing on the fresh survey.",
  promptHint:
    "Create a local survey and draw a named paved road to the rim. The optional measured upper crossing is reviewed separately after the survey commits.",
  cameraHint: "Drag to orbit, scroll or pinch to zoom, and select a part to inspect it.",
  async open(source, controls, telemetry, signal) {
    const attempt = new AbortController();
    const lifetime = AbortSignal.any([signal, attempt.signal]);
    let base: Awaited<ReturnType<PlayerCapability["open"]>> | undefined;
    const cold = source.kind === "restored" && !source.continueLiveEdits;
    try {
      let committedRoad: CommittedRoadDisplay | undefined;
      if (source.kind === "restored") {
        const { journal } = source,
          { head } = journal.snapshot();
        if (
          head.catalog !== roadPageCatalog ||
          (cold ? !head.parent : !!head.parent || liveRoadSurveys.get(journal) !== signal)
        )
          throw new PlayerPlanningFault("This signed road view does not own the requested World.");
        const read = telemetry.start("player.site.saved-road.read");
        let checked = false;
        try {
          committedRoad = await readCommittedRoad(journal, lifetime);
          read.setAttribute("scenurgy.road.published", !!committedRoad);
          checked = true;
        } finally {
          telemetry.finish(read, lifetime.aborted ? "cancelled" : checked ? "ok" : "error");
        }
      }
      const parent = controls.step.parentElement;
      const liveAmendment: LiveSiteAmendment | undefined =
        !cold && !committedRoad && parent
          ? async (journal, worker, trace) => {
              const [{ workerRoadSeats }, { roadCrossingAmendment }] = await Promise.all([
                import("../../compute/road-seats"),
                import("../road-crossing-authoring"),
              ]);
              lifetime.throwIfAborted();
              return roadCrossingAmendment(
                journal,
                signal,
                lifetime,
                telemetry,
                workerRoadSeats(worker(), telemetry, trace),
              );
            }
          : undefined;
      base = await sitePresentation.open.call(roadSurvey, source, controls, telemetry, lifetime, {
        ...(committedRoad && { committedRoad }),
        ...(liveAmendment && { liveAmendment }),
      });
      const { journal } = base;
      if (source.kind === "fresh") liveRoadSurveys.set(journal, signal);
      if (cold && !committedRoad && parent) {
        const { bindRoadOutletReview } = await import("../road-outlet-review");
        await bindRoadOutletReview(journal, parent, lifetime);
      }
      lifetime.throwIfAborted();
      return {
        ...base,
        dispose() {
          attempt.abort();
          base?.dispose();
        },
      };
    } catch (error) {
      attempt.abort();
      base?.dispose();
      throw error;
    }
  },
};

// A bookmarked root cannot acquire an author merely by being redisplayed.
const liveGradeSurveys = new WeakMap<WorldJournal, AbortSignal>();

/** Same exact v2 edition and ordinary World viewport for fresh reviews and
 * cold readback. Only a new Player session that created the root can edit. */
const gradeSurvey: PlayerCapability = {
  ...site,
  ...siteAuthoring(() => siteForLock(gradeReplayCatalog)),
  title: "Graded road survey",
  requirementsHint:
    "Draw a dry road with a free interior end on level ground. Review its terminal and grade separately after generation.",
  promptHint:
    "Draw an ordinary cardinal dry road with a free interior end. The viewer can then review a supported terminal and elevated approach separately.",
  cameraHint: "Drag to orbit, scroll or pinch to zoom, and select a road part to inspect it.",
  async open(source, controls, telemetry, signal) {
    const attempt = new AbortController();
    const lifetime = AbortSignal.any([signal, attempt.signal]);
    let base: Awaited<ReturnType<PlayerCapability["open"]>> | undefined;
    const cold = source.kind === "restored" && !source.continueLiveEdits;
    try {
      let retained: SiteViewportOptions["retained"];
      let wedge: DurableId | undefined;
      if (source.kind === "restored") {
        const { journal } = source;
        const { head } = journal.snapshot();
        if (
          head.catalog !== gradeReplayCatalog ||
          (cold ? !head.parent : !!head.parent || liveGradeSurveys.get(journal) !== signal)
        )
          throw new PlayerPlanningFault("This graded road view does not own the requested World.");
        const { selectSiteGrade, restoreSiteRoadDisplay } = await import(
          "../../rendering/site/transport/grade-display"
        );
        lifetime.throwIfAborted();
        const selection = selectSiteGrade(journal);
        if (selection.kind === "Invalid")
          throw new PlayerPlanningFault("The saved road grade could not be completely verified.");
        if (selection.kind === "Retained") {
          const selected = selection.selected;
          wedge = selected;
          retained = (world, kit, plan, stop) =>
            restoreSiteRoadDisplay(
              world,
              kit,
              plan,
              selected,
              stop,
              cold ? "archive" : "active-root",
            );
        }
      }
      const liveAmendment: LiveSiteAmendment | undefined = cold
        ? undefined
        : async (journal, _worker, _trace, attachment) => {
            if (attachment === "grade") return;
            const { gradedRoadAmendment } = await import("../grade-authoring");
            lifetime.throwIfAborted();
            return gradedRoadAmendment(journal, signal, lifetime, telemetry, wedge);
          };
      base = await sitePresentation.open.call(gradeSurvey, source, controls, telemetry, lifetime, {
        ...(retained && { retained }),
        ...(liveAmendment && { liveAmendment }),
      });
      if (source.kind === "fresh") liveGradeSurveys.set(base.journal, signal);
      lifetime.throwIfAborted();
      return {
        ...base,
        dispose() {
          attempt.abort();
          base?.dispose();
        },
      };
    } catch (error) {
      attempt.abort();
      base?.dispose();
      throw error;
    }
  },
};

// Archives only receive the cold path. An eligible fresh wet root stays
// affiliated with the same outer Player lifetime across authorized re-display.
const nativeLiveSurveys = new WeakMap<WorldJournal, AbortSignal>();

/** The dry edition remains archive-only. The wet edition may also be opened
 * explicitly through an exact imported/ready-made genesis preset, never
 * through Standard or a new tool-menu authority. */
function nativeArchiveRecipient(
  catalog: string,
  title: string,
  authorWet = false,
): PlayerCapability {
  const archived: PlayerCapability = {
    ...site,
    ...siteAuthoring(() => siteForLock(catalog)),
    title,
    requirementsHint: authorWet
      ? "Survey dry road ends either side of water. An explicit reviewed requirement can connect them after generation."
      : site.requirementsHint,
    cameraHint: "Drag to orbit, scroll or pinch to zoom, and select a route part to inspect it.",
    async open(source, controls, telemetry, signal) {
      const saved = source.kind === "restored" ? source.journal : undefined;
      const cold = source.kind === "restored" && !source.continueLiveEdits;
      const fresh = source.kind === "fresh";
      const writing =
        authorWet &&
        (fresh ||
          (source.continueLiveEdits &&
            !source.journal.head().parent &&
            nativeLiveSurveys.get(source.journal) === signal));
      if (
        (!writing && (!cold || !saved?.head().parent)) ||
        (saved && saved.head().catalog !== catalog)
      )
        throw new PlayerPlanningFault(
          "This saved native route view does not own the requested World.",
        );
      const { selectNativeRouteDisplay, restoreNativeRouteDisplay } = await import(
        "../../rendering/site/transport/native-connect-display"
      );
      const selected = saved ? selectNativeRouteDisplay(saved) : ({ kind: "Original" } as const);
      const retainedFault = "The saved native route could not be completely verified.";
      if (selected.kind === "Invalid") throw new PlayerPlanningFault(retainedFault);
      const writableSurvey = writing && selected.kind === "Original";
      const editor = writableSurvey
        ? await import("../../composition/transport/native-bridge")
        : undefined;
      signal.throwIfAborted();
      const opened = await sitePresentation.open.call(
        archived,
        source,
        controls,
        telemetry,
        signal,
        {
          ...(selected.kind === "Retained" && {
            retained: (world, kit, plan, stop) =>
              restoreNativeRouteDisplay(world, kit, plan, selected.owner, stop),
            retainedFault,
          }),
          ...(editor && {
            siteLayout: editor.nativeBridgeLayout,
            liveAmendment: async (
              journal,
              _worker,
              _trace,
              _attachment,
              gateway,
              viewportLifetime,
            ) => {
              if (!gateway || !viewportLifetime || journal.head().revision !== 1) return;
              const [{ portableSiteAmendment }, { nativeRouteDraft }, { routeBridge }] =
                await Promise.all([
                  import("../portable-amendment"),
                  import("../../composition/transport/native-connect-contract"),
                  import("../../composition/transport/native-bridge-contract"),
                ]);
              return portableSiteAmendment(journal, gateway, signal, viewportLifetime, {
                draft: (head, id) => ({
                  ...nativeRouteDraft(head, id, routeBridge, []),
                  constraints: [],
                }),
                review: editor.reviewNativeBridge,
                help: "Paste one hard routebridge:cross requirement. Include two surveyed dry road ends (X,Z), width and headroom in mm, grade in ‰, water clearance, bearing length and slab depth in mm, and zero piers. Review never changes the World.",
              });
            },
          }),
        },
      );
      if (fresh && writableSurvey) nativeLiveSurveys.set(opened.journal, signal);
      return opened;
    },
  };
  return archived;
}

const nativeArchives = new Map([
  [nativeConnectCatalog, nativeArchiveRecipient(nativeConnectCatalog, "Saved native connection")],
  [nativeBridgeCatalog, nativeArchiveRecipient(nativeBridgeCatalog, "Reviewed river span", true)],
]);

const liveVergeSurveys = new WeakMap<WorldJournal, AbortSignal>();

/** Ordinary cold companions keep their exact read. Only a fresh request
 * explicitly opened via the pinned fence preset may add a public-space
 * authoring port; neither a recovered archive nor a copied root can edit. */
function companionRecipient(catalog: string, load: CompanionLink): PlayerCapability {
  const verge = catalog === sidewalkFenceCatalog;
  const recipient: PlayerCapability = {
    ...site,
    ...siteAuthoring(() => siteForLock(catalog)),
    async open(source, controls, telemetry, signal) {
      const original = source.kind === "restored" ? source.journal : undefined;
      const head = original?.head();
      const cold = source.kind === "restored" && !source.continueLiveEdits && !!head?.parent;
      const live =
        verge &&
        (source.kind === "fresh" ||
          !!(
            source.continueLiveEdits &&
            !head?.parent &&
            liveVergeSurveys.get(source.journal) === signal
          ));
      if ((!cold && !live) || (head && head.catalog !== catalog))
        throw new PlayerPlanningFault(
          "This saved Site reader does not own the requested continuation.",
        );

      // The post-commit view owns no generation gateway. Verify the already
      // published roster against the same live journal and compiled reader.
      const reopened: CompanionRead = async (journal, stop, options) => {
        if (original !== journal || liveVergeSurveys.get(journal) !== signal || stop.aborted)
          return;
        return projectPlayerCompanions(journal, load, stop, options);
      };
      const view = await sitePresentation.open.call(
        recipient,
        source,
        controls,
        telemetry,
        signal,
        cold
          ? { companions: true }
          : head?.revision === 2
            ? { companions: reopened }
            : {
                async liveAmendment(journal, _worker, _trace, _attachment, gateway, lifetime) {
                  if (!gateway || !lifetime) return;
                  const { sidewalkPopulationAmendment } = await import(
                    "../sidewalk-population-amendment"
                  );
                  return sidewalkPopulationAmendment(journal, signal, lifetime);
                },
              },
      );
      if (verge && source.kind === "fresh") liveVergeSurveys.set(view.journal, signal);
      return view;
    },
  };
  retainedCompanions.set(recipient, { catalog, load });
  return recipient;
}

// Only the exact fresh caller owns a live amendment. Continue borrows the
// independent verifier but never revives that caller's authority.
const liveJoinedFloors = new WeakMap<WorldJournal, AbortSignal>();
/** @param catalog - An exact installed native joined-usage edition.
 * @param load - Independently linked producer and receiver(s) for this edition.
 * @returns The same scoped review, readback and optical-only viewport. A
 * selected scene or quoted asset ID does not select a new authority. */
function joinedSupportTool(
  catalog: string,
  load: typeof loadJoinedFloor | typeof loadJoinedTabletop,
): PlayerCapability {
  const recipient: PlayerCapability = {
    ...site,
    ...siteAuthoring(() => siteForLock(catalog)),
    async open(source, controls, telemetry, signal) {
      const [{ kit, link }, reader] = await Promise.all([
        load(),
        import("../../composition/site/floor-recipient"),
      ]);
      const original = source.kind === "restored" ? source.journal : undefined;
      const head = original?.head();
      const cold = source.kind === "restored" && !source.continueLiveEdits && !!head?.parent;
      const live =
        source.kind === "fresh" ||
        (source.continueLiveEdits === true &&
          !head?.parent &&
          liveJoinedFloors.get(source.journal) === signal);
      if ((!cold && !live) || (head && head.catalog !== catalog))
        throw new PlayerPlanningFault("This view does not own the joined floor edition.");
      const outputs = "receivers" in link ? link.receivers : [link];
      const ownerIds = new Map(
        outputs.flatMap(({ output }) =>
          (original?.read().byType(output, undefined, 2) ?? []).map(
            (owner) => [owner.id, owner] as const,
          ),
        ),
      );
      if (ownerIds.size > 1)
        throw new PlayerPlanningFault(
          "More than one joined furnishing cannot be verified in this view.",
        );
      const owner = ownerIds.values().next().value;
      const display = await sitePresentation.open.call(
        recipient,
        source,
        controls,
        telemetry,
        signal,
        owner
          ? {
              joinedFloor: {
                current: reader.joinedFloorDisplayCurrent,
                async read(journal, stop, readback) {
                  const proof =
                    owner.status === "live" &&
                    (await reader.restoreJoinedFloorRecipient(
                      journal,
                      kit,
                      link,
                      owner.id,
                      stop,
                      readback,
                    ));
                  if (!proof)
                    throw new PlayerPlanningFault(
                      "The saved furnishing, support link or native floor could not be verified.",
                    );
                  return proof;
                },
              },
            }
          : live
            ? {
                siteLayout: (nativeKit, operation, ports) => ({
                  catalog,
                  open(journal, trace) {
                    if (nativeKit !== kit) throw Error("Foreign joined floor installation");
                    return reader.joinedFloorGeneration(journal, kit, link, {
                      ...trace,
                      ...(operation && { operation }),
                      ...(ports && { ports }),
                      explicitReview: true,
                    });
                  },
                }),
                async liveAmendment(journal, _worker, _trace, _attachment, gateway, lifetime) {
                  if (!gateway || !lifetime) return;
                  const { joinedFloorAmendment } = await import("../joined-floor-amendment");
                  return joinedFloorAmendment(journal, gateway, signal, lifetime, (command, stop) =>
                    reader.reviewJoinedFloorRecipient(journal, kit, link, command, stop),
                  );
                },
              }
            : {},
      );
      if (source.kind === "fresh") liveJoinedFloors.set(display.journal, signal);
      return display;
    },
  };
  return recipient;
}

const joinedFloorRecipient = joinedSupportTool(joinedFloorCatalog, loadJoinedFloor);
const joinedTabletopRecipient = joinedSupportTool(joinedTabletopCatalog, loadJoinedTabletop);

/** An imported sketch can be edited, generated and reopened in its exact
 * original edition. This is not a replacement for the 1.9 tool or a prompt
 * alias. Keep the same recipient identity across rebind and Continue. */
const importedSketches = new Map<string, PlayerCapability>();

/** Read-only Continue for the exact native scoped preview edition. Not a
 * new-World tool, and never a retained singleton author or a live redisplay. */
const scopedRegionalPreview: PlayerCapability = {
  ...site,
  ...siteAuthoring(() => siteForLock(scopedContinuationPreviewCatalog)),
  async open(source, controls, telemetry, signal) {
    if (
      source.kind !== "restored" ||
      source.continueLiveEdits ||
      !source.journal.head().parent ||
      source.journal.head().catalog !== scopedContinuationPreviewCatalog
    )
      throw new PlayerPlanningFault("This view only reviews an exact saved regional preview.");
    return sitePresentation.open.call(scopedRegionalPreview, source, controls, telemetry, signal);
  },
};

/** Trusted menu order is independent of the order in which modules were discovered. */
export const registration = {
  order: 40,
  capability: site,
  tools: {
    primary: "Standard",
    alternatives: [
      {
        label: "Measured walks",
        catalog: routeCatalog,
        capability: {
          ...site,
          ...siteAuthoring(routeSite),
          requirementsHint:
            "Local survey with stock objects and distinct bridges. Require one walk between two entrances along a road section, on a grid up to 32 × 32. Native contact required.",
          promptHint:
            "Stock local survey. One optional directed walk along a road section between entrances, up to 32 × 32 cells. Separate bridges over the same river can use different names and regions.",
        },
      },
      {
        label: "Layered regions",
        catalog: layeredCatalog,
        capability: {
          ...site,
          ...siteAuthoring(layeredSite),
          requirementsHint:
            "Set moving region defaults and override individual cell layers. Includes stock objects, distinct bridges and one optional measured walk. No regional expansion. A measured walk needs native contact and at most 32 × 32 cells.",
          promptHint:
            "Stock local survey with nested region defaults, per-layer point overrides, named bridges and one optional directed walk between entrances (32 × 32 maximum with a required walk).",
        },
      },
      {
        label: "Signed road survey",
        catalog: roadPageCatalog,
        capability: roadSurvey,
      },
      {
        label: "Graded road survey",
        catalog: gradeReplayCatalog,
        capability: gradeSurvey,
      },
      {
        label: "Connected districts",
        catalog: walkNetworkCatalog,
        capability: {
          ...site,
          ...siteAuthoring(walkNetworkSite),
          requirementsHint:
            "Create counted building groups in broad regions. Use Director JSON to connect all selected groups without drawing the streets.",
          promptHint:
            "Use walknet:connect with an undirected graph of population or individual role IDs and no edges. Leave the road routes to the engine.",
        },
      },
      {
        label: "Dense signed districts",
        catalog: densePageAuthorCatalog,
        capability: {
          ...site,
          ...siteAuthoring(densePageAuthorSite),
          requirementsHint:
            "Draw dry streets to the map boundary and specify counted premises in an outside region. When space and the shared page budget permit, up to two buildings can share a signed page.",
          promptHint:
            "Use regional:frontage to set counts and broad outside regions along signed dry streets. Leave building placement and compatible stock to the engine. This edition does not infer a new access road.",
        },
      },
      {
        label: "Reviewed regional expansion",
        catalog: regionalContinuationCatalog,
        capability: regionalContinuationTool,
      },
      {
        label: "Reviewed two-region expansion (experimental)",
        catalog: regionalSequenceCatalog,
        capability: regionalSequenceTool,
      },
      {
        label: "Scoped regional expansion (experimental)",
        catalog: scopedWindowWriteCatalog,
        capability: scopedWindowReleaseTool,
      },
      {
        label: "Mixed-use signed blocks",
        catalog: mixedFrontageCatalog,
        capability: {
          ...site,
          ...siteAuthoring(mixedFrontageSite),
          requirementsHint:
            "Draw a dry street to the map edge. Give different stock groups the same outside bounds to mix their premises in one block. The plan checks distinct lots and their road frontage.",
          promptHint:
            "Use regional:frontage for independent counts on an existing dry street. Share exactly the same outside volume for mixed uses; do not partly overlap or invent new streets.",
        },
      },
      {
        label: "Fitted dwelling",
        catalog: fittedHomeCatalog,
        capability: {
          ...site,
          ...siteAuthoring(() => siteForLock(fittedHomeCatalog)),
          requirementsHint:
            "Choose a one-storey home with a walkable interior, attach independent furniture or storage, and connect its entrance to a dry street.",
          promptHint:
            "Use built:Housing with the hard built:use.Habitable requirement and site:floors 1. Request furniture or storage with site:servedBy(home, item) and connect the home's entrance to outdoor stock by a dry route.",
        },
      },
      {
        label: "Walkable interiors",
        catalog: walkableRoomsCatalog,
        capability: {
          ...site,
          ...siteAuthoring(() => siteForLock(walkableRoomsCatalog)),
          requirementsHint:
            "Ask for a modular interior and connect its rooms in a named graph. Give the building a street approach. For an editable, furnished example, open The turning courts.",
          promptHint:
            "Use rooms:circulation with a rooms:Interior role and one directed room graph. Optional rooms:curveAt names a directed subgraph with one or two horizontal terminal edges. Leave room poses to the planner.",
        },
      },
    ],
  },
  async retained(lock?: string): Promise<readonly PlayerCapability[]> {
    if (lock === joinedFloorCatalog) return [joinedFloorRecipient];
    if (lock === joinedTabletopCatalog) return [joinedTabletopRecipient];
    const imported = lock ? importedSiteSketch(lock) : undefined;
    if (lock && (lock === sampledRoomsCatalog || imported)) {
      const previous = importedSketches.get(lock);
      if (previous) return [previous];
      const recipient = {
        ...site,
        ...siteAuthoring(() => siteForLock(lock), imported?.expectedRevision),
      };
      importedSketches.set(lock, recipient);
      return [recipient];
    }
    if (lock === scopedContinuationPreviewCatalog) return [scopedRegionalPreview];
    if (lock === scopedRepeatWriteCatalog) return [scopedRepeatReleaseTool];
    const native = lock && nativeArchives.get(lock);
    if (native) return [native];
    // This exact catalog already has its ordinary author-and-read tool.
    if (
      lock === regionalContinuationCatalog ||
      lock === regionalSequenceCatalog ||
      lock === scopedWindowWriteCatalog
    )
      return [];
    const companion = lock && installedSiteCompanion(lock);
    if (lock && companion) return [companionRecipient(lock, companion)];
    // Older commands, fields and catalogs stay bound to the same grant without
    // multiplying top-level menu entries or borrowing the active vocabulary.
    const previous = (await retainedSites()).map((kit) => ({
      ...site,
      ...siteAuthoring(() => Promise.resolve(kit)),
    }));
    return previous;
  },
} satisfies PlayerRegistration;
