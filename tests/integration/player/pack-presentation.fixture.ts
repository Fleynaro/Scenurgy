import { canonicalJson, GenerationGateway, parseWorldSeed } from "@scenurgy/contracts";
import {
  allocatePlayerDraft,
  playerGenesis,
  requireField,
  type PlayerDraftContext,
  type PlayerRegistration,
} from "@scenurgy/player-sdk";

/** An independent readout of the access host. Its pack entry imports only public interfaces.
 * @param context - Independently allocated root and seed.
 * @returns The unconsumed root bound to the installed access catalog. */
async function genesis(context: PlayerDraftContext) {
  const { installedGoalAccess } = await import(
    "@scenurgy/settlement-pack/specialists/access/catalog"
  );
  return playerGenesis(context, (await installedGoalAccess()).catalog);
}

/** @param context - Host-owned address and seed. @returns The bounded reference-survey grant. */
async function admission(context: PlayerDraftContext) {
  const [{ installedGoalAccess }, { accessContext, accessScope }] = await Promise.all([
    import("@scenurgy/settlement-pack/specialists/access/catalog"),
    import("@scenurgy/settlement-pack/specialists/access/evidence"),
  ]);
  const { metadata } = await installedGoalAccess();
  return {
    metadata,
    authority: {
      ...context.identity,
      seed: context.seed,
      catalogId: metadata.lock,
      context: accessContext,
      scope: accessScope,
      allowPartial: false,
    },
  };
}

/** @param context - Host grant independent of input bytes. @param command - Exact candidate bytes.
 * @returns The public admission result and original bytes for a subsequent launch. */
async function review(context: PlayerDraftContext, command: string) {
  const { metadata, authority } = await admission(context);
  const result = await new GenerationGateway(metadata, authority).admit(command);
  if (result.kind !== "Admitted") throw Error("Expected a generation request");
  return { ...context, command, hash: result.hash, ir: result.ir };
}

export const registration = {
  order: 5,
  capability: {
    id: "access-survey",
    title: "Access survey",
    parameters: [{ id: "bank", label: "East survey edge (m)", initial: "30" }],
    requirementsHint: "Survey the reach up to the east bank.",
    viewportLabel: "Verified access surface",
    cameraHint: "Read the selected construction.",
    genesis,
    admission,
    review,
    async author(seed, suffix, fields) {
      const context = allocatePlayerDraft(parseWorldSeed(seed), suffix);
      const { accessDraft } = await import("@scenurgy/settlement-pack/specialists/access/world");
      const draft = accessDraft(
        { ...(await genesis(context)), commandCursor: 0 },
        [2, -8, 30],
        [Number(requireField(fields, "bank")), 16, 34],
      );
      return review(context, canonicalJson(draft));
    },
    async open(source, controls, _telemetry, signal) {
      const [{ accessGeneration, restoreAccess }, { WorldJournal }] = await Promise.all([
        import("@scenurgy/settlement-pack/specialists/access/world"),
        import("@scenurgy/world"),
      ]);
      const journal =
        source.kind === "restored"
          ? source.journal
          : new WorldJournal(await genesis(source.request));
      if (source.kind === "fresh") {
        const outcome = await (
          await accessGeneration(journal)
        ).handle(source.request.command, signal);
        if (outcome.kind !== "Committed" || outcome.outcome.hash !== source.request.hash)
          throw Error("Access not admitted");
      }
      const recovered = await restoreAccess(journal, signal);
      if (!recovered) throw Error("Access unavailable");
      controls.status.textContent = recovered.design;
      return {
        journal,
        dispose: () => {
          controls.status.textContent = "";
        },
      };
    },
  },
} satisfies PlayerRegistration;
