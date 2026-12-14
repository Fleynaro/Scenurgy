import { decodeStrictJson, GenerationGateway } from "@scenurgy/contracts";
import {
  PlayerRefusal,
  type PlayerAmendment,
  type ReviewedPlayerRequest,
} from "@scenurgy/player-sdk";
import { siteAuthority, siteContext, siteFrame } from "@scenurgy/settlement-pack/specialists";
import type { WorldHead, WorldJournal } from "@scenurgy/world";
import { sidewalkFenceCatalog } from "../composition/site/sidewalk-fixtures.edition";
import { siteForLock } from "../composition/site-installation";
import {
  applyReviewedSidewalkVerge,
  exportSidewalkVergeProposal,
  reviewSelectedSidewalkVerge,
  type ReviewedVergeSelection,
} from "../composition/transport/sidewalk-fixtures";
import type { VergeSelectionWindow } from "../composition/transport/sidewalk-fixtures/selection-demand";
import { completeSiteAmendment } from "./amendment-delivery";
import { element, labeled } from "./site-editor/controls";

type Profile = Omit<VergeSelectionWindow, "zone" | "clearWidthMm">;
const maxDraft = 65_536;
const maxProfile = 1024;
const refusal = "This population did not verify in the signed interval. No changes made.";

function exactFields(input: unknown, keys: readonly string[]): input is Record<string, unknown> {
  return (
    !!input &&
    typeof input === "object" &&
    !Array.isArray(input) &&
    Object.keys(input).length === keys.length &&
    keys.every((key) => Object.hasOwn(input, key))
  );
}

function parseProfile(text: string): Profile | undefined {
  const value = decodeStrictJson(text, {
    maxBytes: maxProfile,
    maxDepth: 4,
    maxNodes: 24,
    maxArrayItems: 2,
    maxObjectFields: 4,
  });
  if (
    !exactFields(value, ["sides", "headroomMm", "edgeInsetMm", "verge"]) ||
    !Array.isArray(value.sides) ||
    !exactFields(value.verge, ["widthMm", "gapMm"]) ||
    typeof value.headroomMm !== "number" ||
    typeof value.edgeInsetMm !== "number" ||
    typeof value.verge.widthMm !== "number" ||
    typeof value.verge.gapMm !== "number"
  )
    return;
  const sides = (value.sides as unknown[]).filter(
    (side) => side === "positive" || side === "negative",
  );
  if (sides.length !== value.sides.length) return;
  // Range, duplicates and the unchanged full sidewalk width are checked in
  // the shared physical admission. Neither side names nor data are a lease.
  return {
    sides,
    headroomMm: value.headroomMm,
    edgeInsetMm: value.edgeInsetMm,
    verge: { widthMm: value.verge.widthMm, gapMm: value.verge.gapMm },
  };
}

function draftScaffold(head: WorldHead) {
  return JSON.stringify(
    {
      schemaVersion: 1,
      op: "World.Generate",
      commandId: "player:public-space-" + crypto.randomUUID(),
      world: head.world,
      timeline: head.timeline,
      catalog: head.catalog,
      seed: head.seed,
      expectedRevision: head.revision,
      context: siteContext,
      scope: { frame: siteFrame, unit: "m", min: null, max: null },
      commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
      entities: [],
      constraints: [],
    },
    null,
    2,
  );
}

/** Same-live-root authoring data, not an imported revision-one grant.
 * The exact native V3 host admits and reviews both documents. The shared
 * amendment shell sees the real submitted request, with a disclosed preview
 * of the unchanged Director source beside it. */
export function sidewalkPopulationAmendment(
  journal: WorldJournal,
  session: AbortSignal,
  lifetime: AbortSignal,
): PlayerAmendment | undefined {
  const before = journal.snapshot(),
    { head, view } = before;
  const current = () =>
    !session.aborted && !lifetime.aborted && journal.head() === head && journal.read() === view;
  if (head.parent || head.revision !== 1 || head.catalog !== sidewalkFenceCatalog || !current())
    return;
  let issued:
    | {
        readonly request: ReviewedPlayerRequest;
        readonly approval: ReviewedVergeSelection;
        readonly original: string;
      }
    | undefined;
  let epoch = 0;
  let consumed = false;
  return {
    title: "Populate a signed public interval",
    subject: "public space",
    controls(container) {
      const director = element("textarea"),
        profile = element("textarea");
      director.rows = 12;
      director.maxLength = maxDraft;
      director.spellcheck = false;
      director.value = draftScaffold(head);
      profile.rows = 5;
      profile.maxLength = maxProfile;
      profile.spellcheck = false;
      profile.value = JSON.stringify(
        {
          sides: ["negative", "positive"],
          headroomMm: 2200,
          edgeInsetMm: 20,
          verge: { widthMm: null, gapMm: 20 },
        },
        null,
        2,
      );
      container.append(
        element(
          "p",
          "Use the current World and revision shown in the draft. Set metric min/max bounds over one signed promenade, new fixture roles and optional site:count / site:include. Set the separate dry verge width in millimetres. Review leaves the World unchanged.",
        ),
        labeled("Director public-space JSON", director),
        labeled("Dry verge profile JSON", profile),
      );
      return () =>
        new Map([
          ["director", director.value],
          ["verge", profile.value],
        ]);
    },
    async review(fields, signal) {
      if (!current() || consumed) throw new PlayerRefusal(refusal);
      const review = ++epoch;
      issued = undefined;
      const raw = fields.get("director");
      const stop = AbortSignal.any([session, lifetime, ...(signal ? [signal] : [])]);
      const check = () => {
        stop.throwIfAborted();
        if (!current() || review !== epoch) throw new PlayerRefusal(refusal);
      };
      try {
        const profile = parseProfile(fields.get("verge") ?? "");
        if (!raw || raw.length > maxDraft || !profile) throw new PlayerRefusal(refusal);
        check();
        const result = await exportSidewalkVergeProposal(journal, raw, profile, stop);
        check();
        if (result.kind === "NeedsInput")
          throw new PlayerRefusal(
            "The bounds reach two signed streets. Narrow the interval. No changes made.",
          );
        if (result.kind !== "Proposal")
          throw new PlayerRefusal(
            result.reason === "BudgetExceeded"
              ? "The bounded search did not find a verified fit in time. Narrow the interval or count range. No changes made."
              : refusal,
          );
        const approval = await reviewSelectedSidewalkVerge(
          journal,
          raw,
          result.selected.window,
          result.selected,
          stop,
        );
        check();
        if (
          approval.kind !== "Reviewed" ||
          approval.intent !== result.director.hash ||
          approval.hash !== result.explicit.hash ||
          approval.command !== result.explicit.command
        )
          throw new PlayerRefusal(refusal);
        const kit = await siteForLock(head.catalog);
        const proof = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
          approval.command,
        );
        check();
        if (proof.kind !== "Admitted" || proof.hash !== approval.hash)
          throw new PlayerRefusal(refusal);
        const request = Object.freeze({
          command: approval.command,
          hash: proof.hash,
          ir: proof.ir,
          seed: head.seed,
          identity: Object.freeze({ world: head.world, timeline: head.timeline }),
        });
        issued = { request, approval, original: raw };
        return request;
      } catch (error) {
        stop.throwIfAborted();
        if (error instanceof PlayerRefusal) throw error;
        throw new PlayerRefusal(refusal);
      }
    },
    reviewPreview(request) {
      if (request !== issued?.request) return;
      return (
        "Director draft (read-only provenance)\n" +
        issued.original +
        "\n\nExact measured World.Generate to publish\n" +
        request.command
      );
    },
    describeReview(request) {
      if (request === issued?.request)
        return "The actual selected stock and both sidewalks verified. Nothing changed. Check your draft and the separately measured positions before applying.";
      return undefined;
    },
    async submit(request, attempt) {
      const exact = issued;
      if (consumed || !current() || !exact || exact.request !== request || !request.ir)
        return { kind: "Stale" };
      consumed = true;
      issued = undefined;
      const signal = AbortSignal.any([session, lifetime, attempt]);
      let reason = refusal;
      try {
        const result = await applyReviewedSidewalkVerge(journal, exact.approval, signal);
        if (result.kind === "Unresolved" && result.reason === "Stale") return { kind: "Stale" };
      } catch {
        if (attempt.aborted) reason = "The reviewed population was stopped.";
      }
      return completeSiteAmendment(journal, before, session, request.ir.commandId, request, reason);
    },
  };
}
