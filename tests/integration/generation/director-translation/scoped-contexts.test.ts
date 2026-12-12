import { expect, it } from "vitest";
import { author, canonicalJson, type GenerationDraft } from "@scenurgy/contracts";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { TranslationSession } from "@scenurgy/world-host/director-translation";
import { reviewItems } from "@scenurgy/world-host/director-translation/browser";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../../apps/client/composition/installed";
import { bundledSite } from "../../../../apps/client/composition/site-installation";
import { site } from "../../../../apps/client/player/capabilities/site.player";
import { oldContext, scopeFixture, scopeInstruction, scopedReply } from "./scoped-contexts";
import { worldMessages } from "../../../../apps/world-host/director-translation/world-prompt";
import { proposal } from "./fixtures";

it("lets ordinary text refinement review scoped defaults without replacing a hard floor or an old scope", async () => {
  const kit = await bundledSite();
  const { root, original, manuallyScoped } = scopeFixture(kit);
  const context = { seed: root.seed, identity: root };
  const stop = new AbortController().signal;
  const host = await installedWorldGeneration();
  const manual = await site.review(context, manuallyScoped);
  // Verify the actual general gateway understood this combination before
  // testing the review path. There is no need for a new provider or method.
  const direct = new WorldJournal(root);
  expect(await host.handle(direct, manual.command, stop)).toMatchObject({ kind: "Committed" });
  const checkpoint = direct.captureRootCheckpoint();
  const baseline = await restoreSite(
    WorldJournal.recover(root, structuredClone(checkpoint)),
    undefined,
    kit,
  );
  expect(Object.fromEntries(baseline.plan.placed.map((p) => [p.id, p.floors]))).toMatchObject({
    gate: 1,
    lookout: 3,
    archive: 2,
    spare: 1,
  });
  const population = baseline.request.populations?.find(({ role }) => role === "cabins");
  expect(population?.ids).toHaveLength(2);
  for (const member of population?.ids ?? [])
    expect(baseline.plan.placed.find(({ id }) => member === id)?.floors).toBe(2);
  expect(baseline.plan.tiles[13 * 26 + 13]?.vegetation).toBe(0.47);

  const grant = await site.admission(context);
  let prompt = "";
  const translator = new TranslationSession(grant.metadata, grant.authority, {
    translate(input) {
      prompt = worldMessages(input)[0]?.content ?? "";
      return Promise.resolve(scopedReply());
    },
  });
  const reviewed = await translator.review(scopeInstruction, original, stop);
  expect(
    reviewed,
    "an additive review already inside the public authority must be reviewable",
  ).toMatchObject({
    kind: "review",
    hash: manual.hash,
  });
  if (reviewed.kind !== "review") return;
  const items = reviewItems(reviewed, grant.metadata, grant.authority.context);
  expect(items.map(({ path, label }) => [path, label])).toEqual([
    ["/contexts/1", "Scoped defaults"],
    ["/contexts/2", "Scoped defaults"],
    ["/contexts/3", "Scoped defaults"],
  ]);
  expect(items[2]?.title).toContain("Storeys");
  expect(items[2]?.title).toContain("lookout");
  expect(items[2]?.title).toContain("ward");
  expect(items[2]?.title).toContain("= 3.000");
  expect(items[0]?.note).toContain("Direct hard");
  expect(items[1]?.note).toContain("Explicit: gate: Storeys = 1.");
  expect(prompt).toContain('"contexts","value":');
  expect(prompt).toContain("Never reassign a role or replace an older default");
  expect(reviewed.command).toContain('"value":2.0000');
  const newWorld = new WorldJournal(root);
  expect(newWorld.head().revision).toBe(0);
  expect(await host.handle(newWorld, reviewed.command, stop)).toMatchObject({ kind: "Committed" });
  expect((await restoreSite(newWorld, undefined, kit)).plan).toEqual(baseline.plan);
  expect(direct.captureRootCheckpoint()).toEqual(checkpoint);
}, 20000);

it("refuses duplicate scope IDs, role reassignment, default shadowing and inherited commitment redirection", async () => {
  const kit = await bundledSite();
  const { root, original } = scopeFixture(kit);
  const context = { seed: root.seed, identity: root };
  const { metadata, authority } = await site.admission(context);
  const review = (reply: string, base = original) =>
    new TranslationSession(metadata, authority, {
      translate: () => Promise.resolve(reply),
    }).review(scopeInstruction, base);
  const row = { id: "bridgehead", roles: ["lookout"], defaults: [{ op: "site:floors", value: 3 }] };
  await expect(review(scopedReply([{ ...row, id: oldContext.id }]))).resolves.toMatchObject({
    kind: "rejected",
    path: "/contexts/1/id",
  });
  await expect(review(scopedReply([{ ...row, roles: ["archive"] }]))).resolves.toMatchObject({
    kind: "rejected",
    path: "/contexts/1/roles/0",
  });
  await expect(review(scopedReply([{ ...row, parent: "farUnknown" }]))).resolves.toMatchObject({
    kind: "rejected",
    path: "/contexts",
  });
  const source = { start: 0, end: scopeInstruction.length };
  const overwrite = author.require("rewrite", "site:floors", author.ref("archive"), 3);
  await expect(
    review(
      proposal([
        { target: "contexts", value: row, source },
        { target: "constraints", value: overwrite, source },
      ]),
    ),
  ).resolves.toMatchObject({ kind: "rejected", path: "/contexts" });

  // Adding a legitimate earlier-sorted role can renumber inherited constraints.
  // The old authority admits all-required delivery, but its explicit commitment
  // reference must still mean the same thing after an additive interpretation.
  const raw = JSON.parse(original) as GenerationDraft;
  const grouped = {
    ...raw,
    commit: {
      ...raw.commit,
      groups: [
        {
          id: "old-check",
          policy: "requiredNow" as const,
          roles: [],
          constraints: ["context.0"],
        },
      ],
    },
  };
  const initial = await site.review(context, canonicalJson(grouped));
  const role = { id: "a-first", type: "site:House", reuse: "new" as const };
  const earlier = { ...row, roles: [role.id] };
  const combined = await site.review(
    context,
    canonicalJson({
      ...grouped,
      entities: [...grouped.entities, role],
      contexts: [oldContext, earlier],
    }),
  );
  expect(initial.ir?.constraints.find(({ id }) => id === "context.0")?.inherited?.from).toBe(
    oldContext.id,
  );
  expect(combined.ir?.constraints.find(({ id }) => id === "context.0")?.inherited?.from).toBe(
    earlier.id,
  );
  await expect(
    review(
      proposal([
        { target: "entities", value: role, source },
        { target: "contexts", value: earlier, source },
      ]),
      initial.command,
    ),
  ).resolves.toMatchObject({ kind: "rejected", path: "/commit/groups" });
  // An independent ordinary descendant is allowed to inherit a still-current
  // parent without needing to duplicate, reparent or widen that declaration.
  await expect(
    review(scopedReply([{ id: "child", parent: oldContext.id, roles: ["lookout"], defaults: [] }])),
  ).resolves.toMatchObject({ kind: "review" });
}, 20_000);
