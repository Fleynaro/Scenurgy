import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import type { Cell, SitePlan } from "@scenurgy/settlement-pack";
import { restoreSite, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";
import { bundledSite } from "../../../apps/client/composition/site-installation";
import { site } from "../../../apps/client/player/capabilities/site.player";
import { readSiteSketch } from "../../../apps/client/player/site-editor/read";
import { sketchVocabulary } from "../../../apps/client/player/site-editor/vocabulary";
import {
  coarse,
  displaced,
  shiftedDraft,
  shiftedPaint,
  shiftedWireOrigin,
} from "./director-shifted-field-input";

it.each([coarse, displaced])(
  "links a hard shifted raster with $pitch m cells beside the fine Composer map",
  async (field) => {
    const signal = new AbortController().signal;
    const kit = await bundledSite();
    const { root, command, sketch } = shiftedDraft(kit, field);
    const admitted = await site.review({ seed: root.seed, identity: root }, command);
    const original = new WorldJournal(root);
    const host = await siteGeneration(original, undefined, { installation: kit });
    expect(await host.handle(admitted.command, signal)).toMatchObject({ kind: "Committed" });
    const originalCheckpoint = original.captureRootCheckpoint();

    /** The 3:1 case must protect nine fine cells, and the 1:1 case must still
     * honour a translated origin. Raw sample indices alone cannot certify either. */
    const exactCells = ({ tiles }: SitePlan) => {
      const [originX, originZ] = field.offset;
      const r = field.span;
      for (const [sx, sz] of [
        [1, 2],
        [2, 0],
      ] as const) {
        const x = originX + sx * r,
          z = originZ + sz * r;
        for (let dx = 0; dx < r; dx++)
          for (let dz = 0; dz < r; dz++) expect(tiles[(z + dz) * 23 + x + dx]?.excluded).toBe(true);
        expect(tiles[z * 23 + x - 1]?.excluded).toBe(false);
        expect(tiles[sz * 23 + sx]?.excluded).toBe(false);
      }
    };
    exactCells((await restoreSite(original, undefined, kit)).plan);
    await expect(site.editFields?.recover(admitted)).resolves.toBeUndefined();
    const linked = await site.editFields?.link?.(admitted);
    expect(
      linked,
      "recognizing the paint op must not relocate the field's authored coordinates",
    ).toBeDefined();
    if (!linked) return;
    expect(linked.descriptors.map(({ name }) => name)).toEqual([
      "field.exclude · site:paint",
      "Shape · exclude",
    ]);
    expect(readSiteSketch(linked.fields.get("sketch") ?? "", sketchVocabulary(kit))).toEqual(
      sketch,
    );
    const unchanged = await linked.author(
      root.seed,
      root.world.slice("player:world-".length),
      linked.fields,
    );
    expect(unchanged.hash).toBe(admitted.hash);
    if (field.span === 3) expect(unchanged.command).toContain(shiftedWireOrigin);

    const paintAndMove = (pin: Cell, suffix: string) =>
      linked.author(
        root.seed,
        suffix,
        new Map([
          [
            "sketch",
            canonicalJson({
              ...sketch,
              items: sketch.items.map((i) => (i.id === "marker" ? { ...i, pin } : i)),
              samples: [...sketch.samples, { at: shiftedPaint, layer: "forest", value: 0.57 }],
            }),
          ],
        ]),
      );
    const moved = await paintAndMove([6, 12], "d2800c37-3696-47cc-9167-cce444a42352");
    expect(moved.ir?.shapes.exclude).toEqual(admitted.ir?.shapes.exclude);
    const head = await site.genesis(moved),
      fresh = new WorldJournal(head);
    const freshHost = await siteGeneration(fresh, undefined, { installation: kit });
    expect(await freshHost.handle(moved.command, signal)).toMatchObject({ kind: "Committed" });
    const { plan } = await restoreSite(
      WorldJournal.recover(head, structuredClone(fresh.captureRootCheckpoint())),
      undefined,
      kit,
    );
    exactCells(plan);
    expect(plan.tiles[shiftedPaint[1] * 23 + shiftedPaint[0]]?.vegetation).toBe(0.57);
    expect(plan.placed.find(({ id }) => id === "marker")?.at).toEqual([6, 12]);

    await expect(
      linked.author(
        root.seed,
        "d2800c37-3696-47cc-9167-cce444a42353",
        new Map([
          [
            "sketch",
            canonicalJson({
              ...sketch,
              samples: [...sketch.samples, { at: [20, 10], layer: "exclude", value: 0 }],
            }),
          ],
        ]),
      ),
    ).rejects.toThrow(/conflicts with an existing name/u);
    const wrong = await paintAndMove(field.blocked, "d2800c37-3696-47cc-9167-cce444a42354");
    const rejected = new WorldJournal(await site.genesis(wrong));
    const rejectingHost = await siteGeneration(rejected, undefined, { installation: kit });
    expect(await rejectingHost.handle(wrong.command, signal)).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(rejected.head().revision).toBe(0);
    expect(original.captureRootCheckpoint()).toEqual(originalCheckpoint);
  },
  20_000,
);

it("retains an independently named hard coarse field beside additional fine paint of the same channel", async () => {
  const kit = await bundledSite();
  const signal = new AbortController().signal;
  const { root, command, sketch } = shiftedDraft(kit, coarse);
  // A distinct user-authored identity leaves the ordinary exclusion brush's
  // canonical name available. Neither shape may take the other's coordinates.
  const separate = command
    .replace('"id":"field.exclude"', '"id":"director.reserve"')
    .replace('"shape":"exclude"', '"shape":"shifted-reserve"')
    .replace('"exclude":{', '"shifted-reserve":{');
  const admitted = await site.review({ seed: root.seed, identity: root }, separate);
  const linked = await site.editFields?.link?.(admitted);
  if (!linked) throw Error("The hard reserve was not retained");
  const fine = await linked.author(
    root.seed,
    "d2800c37-3696-47cc-9167-cce444a42355",
    new Map([
      [
        "sketch",
        canonicalJson({
          ...sketch,
          samples: [...sketch.samples, { at: [20, 10], layer: "exclude", value: 1 }],
        }),
      ],
    ]),
  );
  expect(fine.command).toContain(shiftedWireOrigin);
  expect(fine.ir?.shapes["shifted-reserve"]).toEqual(admitted.ir?.shapes["shifted-reserve"]);
  expect(fine.ir?.shapes.exclude).toMatchObject({
    origin: [0, 0],
    cellSize: 3.5,
    samples: [[20, 10, 1]],
  });
  const reopened = await site.editFields?.link?.(fine);
  expect(reopened?.descriptors.map(({ name }) => name)).toContain("Shape · shifted-reserve");
  const head = await site.genesis(fine),
    journal = new WorldJournal(head);
  const host = await siteGeneration(journal, undefined, { installation: kit });
  expect(await host.handle(fine.command, signal)).toMatchObject({ kind: "Committed" });
  const { plan } = await restoreSite(
    WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint())),
    undefined,
    kit,
  );
  expect(plan.tiles[9 * 23 + 8]?.excluded).toBe(true);
  expect(plan.tiles[10 * 23 + 20]?.excluded).toBe(true);
  expect(plan.tiles[2 * 23 + 1]?.excluded).toBe(false);
});
