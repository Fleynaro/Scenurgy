import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import {
  circulationCapability,
  circulationDraft,
  installedCirculation,
  installCirculation,
  prepareCirculationSupplier,
  restoreCirculation,
} from "@scenurgy/settlement-pack/specialists/circulation";
import {
  constructionParts,
  measuredJoin,
  remeasureRockWalk,
  rockWalkProvider,
  surveyConstruction,
} from "@scenurgy/settlement-pack/specialists/circulation/geometry";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";

const signal = new AbortController().signal;
const terminal = rockWalkProvider("quarry");

it.each([
  { seed: 80711, x: 36000, z: 18000, width: 1500, length: 5000 },
  { seed: 2307, x: 40250, z: 30125, width: 3000, length: 8000 },
])(
  "publishes a dry walk directly into a real covered cut, recovering supplier and floor at $seed",
  async ({ seed, x, z, width, length }) => {
    const base = await installedCirculation();
    const kit = await prepareCirculationSupplier("quarry", "1.0.0", base.pin, [terminal]);
    const edition = await installCirculation(undefined, [kit]);
    expect(edition.pin).toEqual(base.pin);
    expect(edition.metadata.lock).not.toBe(base.metadata.lock);
    const head = {
      world: parseDurableId("survey:site", ""),
      timeline: parseDurableId("survey:initial", ""),
      seed: parseWorldSeed(seed),
      catalog: edition.metadata.lock,
      revision: 0,
      writerEpoch: 1,
      nextSequence: 1,
    };
    const survey = await surveyConstruction(head.seed, signal);
    const probe = survey && terminal.measure({ x, z }, { width, length }, survey, signal);
    if (!probe) throw Error("No admissible rock survey");
    const target = author.ref("drift"),
      approach = author.ref("public");
    const draft = {
      ...circulationDraft(head),
      entities: [
        { id: "public", type: "circulation:Pavement" },
        { id: "drift", type: "quarry:CoveredRun" },
      ],
      shapes: { entry: { kind: "point", position: [x / 1000, probe.floor / 1000, z / 1000] } },
      constraints: [
        author.require("entry", "circulation:at", target, author.shape("entry")),
        author.require("width", "circulation:width", target, { value: width / 1000, unit: "m" }),
        author.require("extent", "circulation:length", target, { value: length / 1000, unit: "m" }),
        author.require("path", "circulation:continues", approach, target),
        author.require("sheltered", "circulation:passage", target),
      ],
    };
    const service = await installedWorldGeneration({}, [circulationCapability(edition)]);
    const journal = new WorldJournal(head);
    expect(await service.handle(journal, canonicalJson(draft), signal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const restored = WorldJournal.recover(head, structuredClone(journal.captureRootCheckpoint()));
    const old = await restoreCirculation(restored, signal, base);
    expect(old).toBeUndefined();
    const cold = await restoreCirculation(restored, signal, edition);
    expect(cold?.edges).toEqual([{ kind: "circulation:continues", from: "public", to: "drift" }]);
    const part = cold?.parts.find((p) => p.offer.role === "drift");
    const pavement = cold?.parts.find((p) => p.offer.role === "public");
    if (!part?.physical.mesh || !pavement) throw Error("Lost joined parts");
    expect(part.offer.packageDigest).toBe(kit.pin.digest);
    expect(part.physical.mesh).toEqual(probe.mesh);
    expect(remeasureRockWalk(part.physical, signal)).toMatchObject({
      kind: "Verified",
      fromMm: [x, probe.floor, z],
      toMm: [x + length, probe.floor, z],
      metrics: { portalPlaneMm: x + 2000, clearWidthMm: width, minCoverMm: 1000, headroomMm: 2500 },
    });
    expect(measuredJoin("circulation:continues", pavement.physical, part.physical, signal)).toBe(
      true,
    );
    expect(measuredJoin("circulation:continues", part.physical, pavement.physical, signal)).toBe(
      false,
    );
    // Independently linked code can propose a perfectly consistent solid
    // and mesh from the wrong survey. A matching label and a matching pair
    // of *its own* pins must not confer the journal's ground grant.
    const foreign = {
      ...terminal,
      measure(...args: Parameters<typeof terminal.measure>) {
        const rock = terminal.measure(...args);
        if (!rock?.mesh || !rock.run?.cut) return;
        const sourcePin = "0".repeat(64);
        const field = { ...rock.run.cut.field, sourcePin };
        return {
          ...rock,
          mesh: { ...rock.mesh, sourcePin },
          run: { ...rock.run, cut: { ...rock.run.cut, field } },
        };
      },
    };
    const impostor = foreign.measure({ x, z }, { width, length }, survey, signal);
    if (!impostor) throw Error("Missing foreign supply");
    expect(remeasureRockWalk(impostor, signal)?.kind).toBe("Verified");
    const untrusted = await installCirculation(undefined, [{ ...kit, links: [foreign] }]);
    const counter = await installedWorldGeneration({}, [circulationCapability(untrusted)]);
    const untouched = new WorldJournal(head);
    expect((await counter.handle(untouched, draft, signal)).kind).toBe("Unresolved");
    expect(untouched.head().revision).toBe(0);
    expect(await restoreCirculation(restored, signal, untrusted)).toBeUndefined();
    await expect(
      installCirculation(undefined, [{ ...kit, links: [rockWalkProvider("quarry", 3000)] }]),
    ).rejects.toThrow("pinned declaration");
  },
);

it("does not borrow a visible arrival from another grant, a capped interior, wet land or an off-grid width", async () => {
  const survey = await surveyConstruction(parseWorldSeed(951), signal);
  const path = constructionParts.find((p) => p.id === "circulation:paving");
  if (!survey || !path) throw Error("Missing surveyed ground");
  const at = { x: 39000, z: 31000 };
  const before = path.measure({ ...at, x: at.x - path.size.length }, path.size, survey, signal);
  const part = terminal.measure(at, terminal.size, survey, signal);
  const cut = part?.run?.cut;
  if (!before || !part?.mesh || !cut) throw Error("Unmeasured bench");
  const sealed = new SubtractiveVolumeBuilder().build({ ...cut.field, voids: [] });
  if (sealed.kind !== "Built") throw Error("No sealed geometry");
  for (const stream of ["geometry", "collision"] as const) {
    const capped = { ...part, mesh: { ...part.mesh, [stream]: sealed.mesh[stream] } };
    expect(measuredJoin("circulation:continues", before, capped, signal)).toBe(false);
  }
  expect(terminal.measure({ ...at, x: 12000 }, terminal.size, survey, signal)).toBeUndefined();
  expect(terminal.measure(at, { ...terminal.size, width: 1550 }, survey, signal)).toBeUndefined();
  expect(
    terminal.measure(
      at,
      terminal.size,
      { ...survey, grid: { ...survey.grid, protectedComplete: false } },
      signal,
    ),
  ).toBeUndefined();
  expect(() => rockWalkProvider("mine", 125)).toThrow(RangeError);
});
