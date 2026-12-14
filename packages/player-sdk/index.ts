import type { GenerationDecision } from "@scenurgy/generation";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { parseDurableId } from "@scenurgy/contracts";
import type {
  BoundedGraph,
  Catalog,
  DurableId,
  GenerationAuthority,
  GenerationIR,
  WorldSeed,
} from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import type { FlightView, GroundViewpoint, SimulationBookmark, PlayerInspection } from "./view";
import type { WorldGenesis, WorldJournal } from "@scenurgy/world";

export type {
  FlightAction,
  FlightExpansion,
  FlightSession,
  FlightView,
  GroundViewpoint,
  SimulationBookmark,
  PlayerInspection,
} from "./view";

/** The host allocates an address before it accepts any editable request. This is a new-root
 * grant, not permission for Director JSON to pick its World, timeline or catalog. */
export interface PlayerDraftContext {
  readonly seed: WorldSeed;
  readonly identity: { readonly world: DurableId; readonly timeline: DurableId };
}
export interface ReviewedPlayerRequest extends PlayerDraftContext {
  /** Original wire bytes, including exact number tokens and duplicate-key checks. */
  readonly command: string;
  /** Semantic hash admitted by the installed public gateway. */
  readonly hash: string;
  /** Normalized requirements for read-only inspection. Execution still re-admits command bytes. */
  readonly ir?: GenerationIR;
}

/** @param seed - Accepted World seed. @param suffix - Unique opaque host-generated UUID.
 * @returns New root namespace shared across all installed projection capabilities. */
export function allocatePlayerDraft(seed: WorldSeed, suffix: string): PlayerDraftContext {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(suffix))
    throw Error("Invalid new World identity");
  return {
    seed,
    identity: {
      world: parseDurableId("player:world-" + suffix, ""),
      timeline: parseDurableId("player:root-" + suffix, ""),
    },
  };
}

/** @param context - Validated host root address. @param installedCatalog - An independently
 * resolved shipped lock, never the lock declared in a director command or archive header.
 * @returns Revision-zero initial writer, identical to the existing upland root convention. */
export function playerGenesis(context: PlayerDraftContext, installedCatalog: string): WorldGenesis {
  return {
    ...context.identity,
    seed: context.seed,
    catalog: installedCatalog,
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
  };
}

/** Presentation declarations are bounded inputs, never capability or builder dispatch names
 * accepted from a World. They describe the form, not the geometric solution. */
export interface PromptField {
  /** Optional brief grammar for multi-installation discovery. Only presentation:
   * both forms must share the exact encoder, grant and admission path. */
  readonly overview?: string;
  readonly guide: string;
  readonly encode: (value: unknown) => string;
  readonly summary: (encoded: string) => Readonly<Record<string, string>>;
}

export interface PlayerParameter {
  /** Request field metadata lazily, only while an explicit prompt is being prepared. */
  readonly prompt?: () => Promise<PromptField>;
  readonly id: string;
  readonly label: string;
  readonly initial: string;
  /** A decimal keypad on some mobile devices lacks a minus key. Signed
   * measurements can request the text keyboard while keeping strict parsing. */
  readonly inputMode?: "text" | "decimal";
  readonly choices?: readonly string[];
  /** Install a compound authoring control in this form and return its data-only snapshot.
   * Only trusted client registrations supply this function. A changed snapshot dispatches
   * a bubbling input event so all pending admissions and interpretations are invalidated. */
  readonly control?: (container: HTMLElement, initial: string) => () => string;
}
export type PlayerFields = ReadonlyMap<string, string>;

/** A fully checked combination of editable fields and verbatim additional terms.
 * A registration supplies this only when it can prove the same complete semantic hash.
 * Its author reuses the original installation but obtains fresh execution authority. */
export interface LinkedPlayerFields {
  readonly fields: PlayerFields;
  /** Optional field views for the linked session. They may show dependent values on
   * the map but must not write them a second time into the field snapshot. */
  readonly parameters?: readonly PlayerParameter[];
  /** Read-only disclosure; edit the original through the normal catalog or JSON editor. */
  readonly descriptors: readonly { readonly name: string; readonly text: string }[];
  readonly author: PlayerCapability["author"];
}

/** A bounded, user-facing planning diagnostic from an installed projection. */
export class PlayerPlanningFault extends Error {}

/** An installed adapter can add a bounded explanation to the report without
 * exposing arbitrary exception messages from storage, transport or renderers. */
export class PlayerRefusal extends Error {}

export function requireField(fields: PlayerFields, name: string): string {
  const value = fields.get(name);
  if (value === undefined) throw Error("Missing player form requirement");
  return value;
}

export type PlayerSource =
  | { readonly kind: "fresh"; readonly request: ReviewedPlayerRequest }
  | {
      readonly kind: "restored";
      readonly journal: WorldJournal;
      readonly viewpoint?: GroundViewpoint;
      readonly simulation?: SimulationBookmark;
      /** Host-granted save access to the exact restored archive lineage and slot. */
      readonly checkpointWritable?: true;
      /** The current player session is redisplaying its own committed writer. Archive
       * recovery leaves this unset, even if its saved checkpoint describes a root. */
      readonly continueLiveEdits?: true;
    };

export interface PlayerControls {
  readonly trace?: (decision: GenerationDecision) => void;
  /** Present verified results only to the attempt that owns the displayed view. */
  readonly inspect?: (evidence: GenerationEvidence) => void;
  readonly status: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly step: HTMLButtonElement;
}
interface PlayerReadback {
  /** @param open - Project the exact terminal journal without running the command again.
   * @returns A verified replacement, or reject so only display can be retried. */
  display(open: () => Promise<PlayerView>): Promise<PlayerView>;
}

/** Publication, terminal refusal and transient retry are intentionally different.
 * Only the installed writer can prove that its claim closed without changing
 * the World. The shell separately checks that fact before restoring Save. */
export type PlayerDelivery =
  | { readonly kind: "Stale" }
  | {
      readonly kind: "Unresolved";
      readonly reason: string;
      /** @param signal - One explicitly requested retry of the same bytes. */
      retry(signal: AbortSignal): Promise<PlayerDelivery>;
    }
  | (PlayerReadback & { readonly kind: "Committed" })
  | (PlayerReadback & { readonly kind: "Refused"; readonly reason: string });

/** Approval port for one edit at the displayed revision. A verified replacement can
 * issue its own port while the same live player session retains write authority. */
export interface PlayerAmendment {
  readonly title: string;
  /** Localized singular subject for the shared controls, such as "crossing". */
  readonly subject?: string;
  /** @param container - Session-local form. @returns A reader of its current choices. */
  controls(container: HTMLElement): () => PlayerFields;
  /** @param fields - Requested changes. @param signal - Current review until edited or delivered.
   * @returns Strictly admitted, inert data for review. */
  review(fields: PlayerFields, signal?: AbortSignal): Promise<ReviewedPlayerRequest>;
  /** @param request - Exact current review. @returns A bounded human-readable selection,
   * shown alongside the original command bytes without changing their meaning. */
  describeReview?(request: ReviewedPlayerRequest): string | undefined;
  /** When a validated draft is lowered, disclose both original input and
   * the exact approved deliverable. Preview never changes submitted bytes. */
  reviewPreview?(request: ReviewedPlayerRequest): string | undefined;
  /** @param request - Only the current review object, consumed synchronously.
   * @param signal - Retire this attempt only. @returns One exact next step. */
  submit(request: ReviewedPlayerRequest, signal: AbortSignal): Promise<PlayerDelivery>;
}

export interface PlayerView {
  readonly amendment?: PlayerAmendment;
  /** Optional free camera over the same rendered World, independent of its saveable observer. */
  readonly flight?: FlightView<PlayerInspection>;
  /** @returns The active grounded observer bookmark at the save barrier, if applicable. */
  viewpoint?(): GroundViewpoint | undefined;
  simulation?(): SimulationBookmark | undefined;
  readonly journal: WorldJournal;
  /** Idempotently release every worker, listener and GPU resource held by this view. */
  dispose(): void;
}

/** A trusted installed **capability**, not one dispatch record per preset or story. Different
 * paths, seeds and envelopes use the same host operation and the same presentation adapter. */
export interface PlayerCapability {
  /** Opt in only after this recipient can survive cold save/replay of its fork suffix. */
  readonly checkpointContinuation?: true;
  readonly id: string;
  readonly title: string;
  readonly parameters: readonly PlayerParameter[];
  readonly requirementsHint: string;
  /** Installed task scope and limits that cannot be inferred from basic controls alone. */
  readonly promptHint?: string;
  /** Optional pack overview. The stock lock never leaves the host. */
  promptExtensions?(): Promise<
    | {
        stock: Catalog;
        lock: string;
        packs: Readonly<Record<string, readonly string[]>>;
      }
    | undefined
  >;
  readonly cameraHint: string;
  readonly viewportLabel: string;
  /** Optionally recover ordinary fields from a reviewed advanced draft. Return undefined when
   * any part of the request cannot survive a full semantic round trip through these controls. */
  readonly editFields?: {
    readonly label: string;
    readonly recover: (request: ReviewedPlayerRequest) => Promise<PlayerFields | undefined>;
    /** Preserve additional expressions beside the basic controls, without flattening them. */
    readonly link?: (request: ReviewedPlayerRequest) => Promise<LinkedPlayerFields | undefined>;
  };
  /** Independent host genesis; never substitute the final head in the archive for this grant. */
  genesis(context: PlayerDraftContext): Promise<WorldGenesis>;
  /** Compile a form into public World.Generate JSON, then admit those bytes. No World created. */
  author(seed: string, suffix: string, fields: PlayerFields): Promise<ReviewedPlayerRequest>;
  /** @param context - Independently allocated root. @returns Scoped metadata and the identical
   * admission grant used by form, edited JSON and translation. No World writer is allocated. */
  admission(context: PlayerDraftContext): Promise<{
    metadata: Catalog;
    authority: GenerationAuthority;
    usage?: Readonly<Record<string, string>>;
    /** Local diagnostic on a graph admitted by this exact edition. Never
     * serialized to a file, transmitted to a translator or consulted as proof. */
    graphIssue?: (
      op: string,
      graph: BoundedGraph,
      strength: string,
      ownerType?: string,
    ) => string | undefined;
  }>;
  /** Re-admit edited bytes against the independently retained context. */
  review(context: PlayerDraftContext, command: string): Promise<ReviewedPlayerRequest>;
  /** Separate admitted creation from a replayed, *already-existing* World. The latter exposes
   * no command or root writer identity, so a projection cannot silently re-run generation. */
  open(
    source: PlayerSource,
    controls: PlayerControls,
    telemetry: Telemetry,
    signal: AbortSignal,
  ): Promise<PlayerView>;
}

/** A build-time contribution to the player menu. Retained editions are eligible only for
 * exact-lock restoration and preset admission. Keep heavy host and render imports lazy. */
export interface PlayerRegistration {
  /** Ascending menu order. The stable capability ID breaks ties. */
  readonly order: number;
  /** Current form, independent admission host and viewport adapter. */
  readonly capability: PlayerCapability;
  /** Explicit alternative authors within the same menu type. Their digests
   * select trusted candidates only: each candidate's independent genesis must
   * still match. Unlike a retained edition these can offer new requests. */
  readonly tools?: {
    /** Title of the standard, initially active tool. */
    readonly primary: string;
    readonly alternatives: readonly {
      readonly label: string;
      readonly catalog: string;
      readonly capability: PlayerCapability;
    }[];
  };
  /** @returns Locally installed historical editions omitted from new-world selection. */
  readonly retained?: (catalog?: string) => Promise<readonly PlayerCapability[]>;
}
