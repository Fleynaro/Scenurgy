import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { promptWorld } from "../../../apps/client/player/prompt-world";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import { preciseMetres, volumeInstruction, volumeIntent } from "./director-precise-volume-input";

it.each([false, true])(
  "links a Director's metric population bounds through real Standard generation (west=%s)",
  async (west) => {
    const kit = await bundledSite();
    expect(kit.feeders).toBe(true);
    const { root, sketch, reply } = volumeIntent(kit, west);
    const signal = new AbortController().signal;
    const host = await installedWorldGeneration();
    let text = "";
    const offered = await promptWorld(
      volumeInstruction,
      root.seed,
      "director",
      [site],
      site,
      {
        translate: (input) => {
          text = input;
          return Promise.resolve(reply);
        },
      },
      signal,
    );
    if (offered.kind !== "offer") throw Error("The precise request was not admitted");
    expect(text).toContain('"regional:frontage"');
    expect(offered.request.command).toContain('"site:count"');
    if (!west) expect(offered.request.command).toContain(preciseMetres);
    const genesis = await site.genesis(offered.request);
    const original = new WorldJournal(genesis);
    // Prove real normal dispatch succeeds first. The test should not be red due
    // to a missing provider, closed feeder or a nonconstructive parcel.
    const result = await host.handle(original, offered.request.command, signal);
    expect(result).toMatchObject({ kind: "Committed" });
    const intact = original.captureRootCheckpoint();
    const before = await restoreSite(original, undefined, kit);
    expect(before.request.frontages).toEqual(sketch.frontages);
    expect(before.plan.districts?.map(({ zone }) => zone).sort()).toEqual([
      "harvest",
      "harvest",
      "orchard",
      "orchard",
    ]);
    expect(before.plan.placed).toHaveLength(5);
    expect(before.plan.feeders?.length ?? 0).toBeGreaterThan(0);

    const linked = await site.editFields?.link?.(offered.request);
    expect(linked, "measured volume bounds cannot shut out independent map controls").toBeDefined();
    if (!linked) return;
    expect(linked.descriptors.map(({ name }) => name)).toEqual([
      "measured.lookouts · site:inside",
      "measured.houses · site:inside",
      "Shape · survey.houses",
      "Shape · survey.lookouts",
    ]);
    const suffix = offered.request.identity.world.slice("player:world-".length);
    const same = await linked.author(root.seed, suffix, linked.fields);
    expect(same.hash).toBe(offered.request.hash);
    const editable = readSiteSketch(linked.fields.get("sketch") ?? "", sketchVocabulary(kit));
    expect(editable).toEqual(sketch);

    const authored = (pin: Cell) =>
      linked.author(
        root.seed,
        "3b18e525-c3bb-43fc-9cd5-5c6ac6efa944",
        new Map([
          [
            "sketch",
            canonicalJson({
              ...editable,
              style: { ...editable.style, hue: 211 },
              items: editable.items.map((entry) =>
                entry.id === "gatehouse" ? { ...entry, pin } : entry,
              ),
            }),
          ],
        ]),
      );
    const changed = await authored([7, 6]);
    if (!west) expect(changed.command).toContain(preciseMetres);
    for (const name of ["survey.houses", "survey.lookouts"]) {
      expect(changed.ir?.shapes[name]).toEqual(offered.request.ir?.shapes[name]);
    }
    const fresh = await site.genesis(changed);
    const applied = new WorldJournal(fresh);
    expect(await host.handle(applied, changed.command, signal)).toMatchObject({
      kind: "Committed",
    });
    const cold = WorldJournal.recover(fresh, structuredClone(applied.captureRootCheckpoint()));
    const { plan, request } = await restoreSite(cold, undefined, kit);
    expect(request.frontages).toEqual(sketch.frontages);
    expect(plan.districts?.map(({ zone }) => zone).sort()).toEqual([
      "harvest",
      "harvest",
      "orchard",
      "orchard",
    ]);
    expect(plan.feeders?.length ?? 0).toBeGreaterThan(0);
    expect(plan.placed.find(({ id }) => id === "gatehouse")?.at).toEqual([7, 6]);
    expect(plan.placed.every(({ style }) => style.hue === 211)).toBe(true);
    const bounds = (form: string, region: readonly number[]) => {
      const all = plan.placed.filter((p) => p.form === form);
      const [x, z, u, v] = region;
      if ([x, z, u, v].some((point) => point === undefined))
        throw Error("Missing reference bounds");
      for (const { at, width, depth } of all) {
        expect(at[0] - (width - 1) / 2).toBeGreaterThanOrEqual(x ?? 0);
        expect(at[0] + (width - 1) / 2).toBeLessThanOrEqual(u ?? 0);
        expect(at[1] - (depth - 1) / 2).toBeGreaterThanOrEqual(z ?? 0);
        expect(at[1] + (depth - 1) / 2).toBeLessThanOrEqual(v ?? 0);
      }
      return all.length;
    };
    // Compute complete cells from the authored surveyed boundaries, not from
    // the editable form. The west permits its envelope past the local edge.
    expect(bounds("house", west ? [0, 2, 9, 8] : [3, 3, 9, 8])).toBe(2);
    expect(bounds("bench", west ? [7, 11, 12, 17] : [7, 12, 11, 15])).toBe(3);

    const contradict = await authored([13, 5]);
    const refused = new WorldJournal(await site.genesis(contradict));
    expect(await host.handle(refused, contradict.command, signal)).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(refused.head().revision).toBe(0);
    expect(original.captureRootCheckpoint()).toEqual(intact);
  },
  20000,
);
