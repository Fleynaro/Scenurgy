import type { GenerationDecision } from "@scenurgy/generation";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { parseDurableId } from "@scenurgy/contracts";
import type {
  Catalog,
  DurableId,
  GenerationAuthority,
  GenerationIR,
  WorldSeed,
} from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import type { GroundViewpoint } from "../../world/checkpoint-slot";
import type { FlightView } from "../../rendering/flight";
import type { PlayerInspection } from "../../rendering/inspection";
import type { WorldGenesis, WorldJournal } from "@scenurgy/world";

export type { PlayerInspection } from "../../rendering/inspection";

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

/** An admitted draft and the independently installed adapter responsible for it. */
export interface EditablePlayerRequest {
  /** Host installation used to obtain the independent grant. */
  readonly capability: PlayerCapability;
  /** Source command and its checked root. */
  readonly request: ReviewedPlayerRequest;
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

/** @param request - Previously admitted bytes from a launch whose root has been consumed.
 * @returns An editable command for a fresh host-issued root. Replace only the three top-level
 * address strings. Authored references, revision preconditions, whitespace and exact decimal
 * tokens remain intact. All actions on these bytes must pass ordinary admission again. */
export function renewPlayerDraft(request: ReviewedPlayerRequest) {
  const suffix = crypto.randomUUID(),
    context = allocatePlayerDraft(request.seed, suffix);
  const address = new Map<string, string>([
    ["world", context.identity.world],
    ["timeline", context.identity.timeline],
    ["commandId", "player:generate-" + suffix],
  ]);
  let depth = 0,
    replacement: string | undefined;
  // Complete JSON strings are single tokens, including escaped quotes, brackets and keys.
  // Admission already checked the grammar and required each address to be a string.
  const command = request.command.replace(
    /("(?:[^"\\]|\\.)*")(\s*:)?|[{}[\]]/gu,
    (token: string, quoted: string | undefined, colon: string | undefined) => {
      if (quoted === undefined) depth += token === "{" || token === "[" ? 1 : -1;
      else if (depth === 1) {
        if (colon) replacement = address.get(JSON.parse(quoted) as string);
        else if (replacement !== undefined) {
          const value = JSON.stringify(replacement);
          replacement = undefined;
          return value;
        }
      }
      return token;
    },
  );
  return { context, command };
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
  readonly choices?: readonly string[];
  /** Install a compound authoring control in this form and return its data-only snapshot.
   * Only trusted client registrations supply this function. A changed snapshot dispatches
   * a bubbling input event so all pending admissions and interpretations are invalidated. */
  readonly control?: (container: HTMLElement, initial: string) => () => string;
}
export type PlayerFields = ReadonlyMap<string, string>;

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
    };

export interface PlayerControls {
  readonly trace?: (decision: GenerationDecision) => void;
  /** Present verified results only to the attempt that owns the displayed view. */
  readonly inspect?: (evidence: GenerationEvidence) => void;
  readonly status: HTMLElement;
  readonly canvas: HTMLCanvasElement;
  readonly step: HTMLButtonElement;
}
export interface PlayerView {
  /** Optional free camera over the same rendered World, independent of its saveable observer. */
  readonly flight?: FlightView<PlayerInspection>;
  /** @returns The active grounded observer bookmark at the save barrier, if applicable. */
  viewpoint?(): GroundViewpoint | undefined;
  readonly journal: WorldJournal;
  /** Idempotently release every worker, listener and GPU resource held by this view. */
  dispose(): void;
}

/** A trusted installed **capability**, not one dispatch record per preset or story. Different
 * paths, seeds and envelopes use the same host operation and the same presentation adapter. */
export interface PlayerCapability {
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
