import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import { buildSiteGeometry, siteRoot, type SiteSketch } from "@scenurgy/settlement-pack";
import {
  habitatSitePack,
  installSiteProviders,
  layeredRoadSitePack,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import {
  installLiteralRoads,
  literalRoadCapability,
  literalRoadDraft,
  literalRoadMembers,
  restoreLiteralRoadGroup,
  type LiteralRoadObservation,
  type LiteralRoadPorts,
} from "@scenurgy/settlement-pack/transport/literal-world";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { observeRoadObstructions } from "../../../apps/client/rendering/site/transport/clearance";
import { splitRoadSheets } from "../../../apps/client/rendering/site/transport/streams";

const id = (name: string) => parseDurableId("literal-world-test:" + name, "");
const signal = new AbortController().signal;
const exactLegacy = "c67002496534122db9b89c753ec6c02442f0a23f5933d0117e575c557cfe1203";
const profiles = [
  { seed: 71004217, pitch: 6.25, axis: 2, sign: 1 },
  { seed: 80115031, pitch: 7.5, axis: 0, sign: -1 },
] as const;
type Sample = (typeof profiles)[number];

/** @param profile - Independent exact rotated Site. @returns A validated real World and
 * the trusted detached reader used by both F11 and historical recovery. */
async function scene(profile: Sample) {
  const packages = [habitatSitePack, layeredRoadSitePack];
  const kit = await installLiteralRoads(packages);
  const genesis = {
    world: id("site"),
    timeline: id("first"),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(profile.seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
  };
  const journal = new WorldJournal(genesis);
  const sketch: SiteSketch = {
    size: 19,
    cellSize: profile.pitch,
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    style: { period: 0.4, richness: 0.5, hue: 128 },
    samples: [],
    items: [],
    links: [],
    courses: [
      {
        id: "local-drive",
        layer: "road",
        vertices:
          profile.axis === 0
            ? [
                [18, 8],
                [13, 8],
              ]
            : [
                [8, 0],
                [8, 5],
              ],
      },
    ],
  };
  const writer = await siteGeneration(journal, undefined, { installation: kit });
  const genesisOutcome = await writer.handle(canonicalJson(siteDraft(genesis, sketch)), signal);
  if (genesisOutcome.kind !== "Committed") throw Error(canonicalJson(genesisOutcome));
  const source = journal.read().byType(siteRoot, undefined, 2)[0]?.id;
  if (!source) throw Error("Missing original paved Site");
  const original = journal.captureRootCheckpoint();
  const selection = { source, aperture: "free-terminus", gradePermille: 140 } as const;

  /** Independently load original Site publication and both near survey streams on every
   * invocation. An explicit singleton scope plus the full range census proves why no
   * foreign native or optical owner is omitted here. */
  const reader = (
    host: WorldJournal,
    change?: (observation: LiteralRoadObservation, count: number) => LiteralRoadObservation,
  ) => {
    let checks = 0,
      permits = 0;
    const ports: LiteralRoadPorts = {
      permit(aperture) {
        permits++;
        return canonicalJson(aperture) === canonicalJson(selection);
      },
      async observe(aperture, origin, stopped) {
        checks++;
        if (
          canonicalJson(aperture) !== canonicalJson(selection) ||
          origin.snapshot.head !== host.head() ||
          origin.source.owner !== source
        )
          return;
        const { plan } = await restoreSite(host, undefined, kit);
        const rendered = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
        if (rendered.owners.length) return;
        const physical = await readSiteSurfaces(rendered, plan, stopped);
        const [solid, extra] = physical?.contacts ?? [];
        if (!physical || !solid || extra || solid.owner !== null) return;
        const obstructed = observeRoadObstructions(rendered, physical.contacts, stopped);
        if (!obstructed || typeof obstructed === "string") return;
        const sheets = splitRoadSheets(rendered, solid);
        if (!sheets) return;
        const axis = profile.axis,
          cross = axis === 0 ? 2 : 0,
          middle = -profile.pitch;
        let end: Vec3 | undefined;
        for (const v of sheets.path.geometry.indices) {
          const p: Vec3 = [
            Number(sheets.path.geometry.positions[3 * v]),
            Number(sheets.path.geometry.positions[3 * v + 1]),
            Number(sheets.path.geometry.positions[3 * v + 2]),
          ];
          if (Math.abs(p[cross] - middle) > profile.pitch / 3) continue;
          if (!end || profile.sign * p[axis] > profile.sign * end[axis]) end = p;
        }
        if (!end) return;
        const fromM: Vec3 = axis === 0 ? [end[0], end[1], middle] : [middle, end[1], end[2]];
        const toMm: [number, number, number] = [fromM[0] * 1000, 125, fromM[2] * 1000];
        toMm[axis] = profile.sign * Math.ceil((profile.sign * toMm[axis] + 1500) / 125) * 125;
        const landingEndMm: [number, number, number] = [...toMm];
        landingEndMm[axis] += profile.sign * 2500;
        // The normal scene includes an attributed ground skirt. Reject ANY other
        // participant whose independent enclosure touches the proposed horizontal scope;
        // only if all such ranges are outside may this detached reader send an empty list.
        const extent = landingEndMm[axis] / 1000;
        if (
          obstructed.some(
            ({ span }) =>
              span.min[axis] <= Math.max(fromM[axis], extent) &&
              span.max[axis] >= Math.min(fromM[axis], extent) &&
              span.min[cross] <= middle + 0.5 &&
              span.max[cross] >= middle - 0.5,
          )
        )
          return;
        const seen: LiteralRoadObservation = {
          fromM,
          toMm,
          landingEndMm,
          bedM: 0,
          widthMm: 1000,
          landingThicknessMm: 125,
          headroomMm: 3000,
          pavement: { ...sheets.path, id: source, frame: origin.source.frame },
          soil: { ...sheets.ground, id: source, frame: origin.source.frame, kind: "soil" },
          obstacles: [],
        };
        return change ? change(seen, checks) : seen;
      },
    };
    return { ports, checks: () => checks, permits: () => permits };
  };
  return { kit, journal, genesis, selection, original, reader };
}

it.each(profiles)(
  "commits both independently supported owners and cold-renews the exact free end at $pitch m",
  async (profile) => {
    const { kit, journal, genesis, selection, original, reader } = await scene(profile);
    const { source } = selection;
    const initial = journal.read().asset(source);
    const initialHistory = journal.birthBatch(source);
    const live = reader(journal);
    const registry = new InstalledLayoutRegistry([literalRoadCapability(kit, live.ports)]);
    const request = literalRoadDraft(journal.head(), id("build"), selection);
    const answer = await registry.handle(journal, request, signal);
    if (answer.kind !== "Committed")
      throw Error(
        canonicalJson({ answer, liveChecks: live.checks(), livePermits: live.permits() }),
      );
    expect(live.checks()).toBe(2);
    expect(live.permits()).toBe(1);
    const members = literalRoadMembers(answer.outcome.hash);
    const group = journal.birthBatch(members.wedge);
    expect(group?.events.map(({ kind }) => kind)).toEqual([
      "Entity.Genesis",
      "Entity.Genesis",
      "Asset.Bind",
      "Asset.Bind",
    ]);
    expect(journal.birthBatch(members.landing)).toBe(group);
    expect(journal.head().revision).toBe(original.head.revision + 1);
    expect(journal.birthBatch(source)).toBe(initialHistory);
    expect(journal.read().asset(source)).toBe(initial);
    const wedge = journal.read().asset(members.wedge);
    const landed = journal.read().asset(members.landing);
    expect(wedge?.recipe.provider).toBe("roadjoin:build.transition");
    expect(landed?.recipe.provider).toBe("roadjoin:build.landing");
    expect(wedge?.recipe.construction).toMatchObject({
      roadJoin: { source, sourceRecipe: initial?.recipe.digest },
    });
    const stored = canonicalJson(wedge?.recipe.construction);
    expect(stored).not.toMatch(/"fromM"|"toMm"|"positions"|"indices"/u);
    await expect(registry.handle(journal, request, signal)).resolves.toMatchObject({
      kind: "GenerationFinalized",
    });
    expect(live.checks()).toBe(2);

    const save = journal.captureRootCheckpoint();
    const cold = WorldJournal.recover(genesis, structuredClone(save));
    const ownReceipt = reader(cold);
    const coldPair = await restoreLiteralRoadGroup(
      cold,
      kit,
      members.wedge,
      ownReceipt.ports,
      signal,
    );
    expect(coldPair?.map(({ asset }) => asset)).toEqual([wedge, landed]);
    expect(ownReceipt.checks()).toBe(1);
    expect(ownReceipt.permits()).toBe(0);
    const fork = cold.fork(id("continue"));
    const readback = reader(fork);
    const restored = await restoreLiteralRoadGroup(
      fork,
      kit,
      members.wedge,
      readback.ports,
      signal,
    );
    if (!restored) throw Error("Missing physical cold pair");
    expect(restored.map(({ asset }) => asset)).toEqual([wedge, landed]);
    expect(restored.map(({ mesh }) => mesh.collision.indices.length)).toEqual([36, 36]);
    expect(readback.checks()).toBe(1);
    expect(readback.permits()).toBe(0);
    const ordinary = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
    expect(ordinary.metadata.lock).toBe(exactLegacy);
    expect(ordinary.stock.rows.map(({ provider }) => provider)).toEqual(
      kit.stock.rows.map(({ provider }) => provider),
    );
    expect(
      await restoreLiteralRoadGroup(fork, ordinary, members.wedge, readback.ports, signal),
    ).toBeUndefined();

    const broken = reader(fork, (o) => {
      const p = o.pavement.collision.positions.slice();
      for (let i = 0; i < p.length; i += 3)
        if (p[i + profile.axis] === o.fromM[profile.axis])
          p[i + 1] = Math.fround(o.fromM[1] + 2 ** -22);
      return {
        ...o,
        pavement: { ...o.pavement, collision: { ...o.pavement.collision, positions: p } },
      };
    });
    expect(
      await restoreLiteralRoadGroup(fork, kit, members.wedge, broken.ports, signal),
    ).toBeUndefined();
    expect(cold.captureRootCheckpoint()).toEqual(save);
  },
);

it("keeps the prior retained Site unchanged when native support disappears during independent F11", async () => {
  const { kit, journal, selection, reader } = await scene(profiles[0]);
  const readback = reader(journal, (o, call) =>
    call === 1
      ? o
      : {
          ...o,
          soil: {
            ...o.soil,
            collision: {
              ...o.soil.collision,
              positions: o.soil.collision.positions.map((value, i) =>
                i % 3 === 1 ? value - 0.125 : value,
              ),
            },
          },
        },
  );
  const registry = new InstalledLayoutRegistry([literalRoadCapability(kit, readback.ports)]);
  const head = journal.head(),
    view = journal.read(),
    body = view.asset(selection.source);
  const unauthorized = literalRoadDraft(head, id("other-bank"), {
    ...selection,
    aperture: "not-nominated",
  });
  await expect(registry.handle(journal, unauthorized, signal)).rejects.toMatchObject({
    code: "Unauthorized",
  });
  expect(readback.checks()).toBe(0);
  const request = literalRoadDraft(head, id("corrupt-native"), selection);
  await expect(registry.handle(journal, request, signal)).rejects.toMatchObject({
    code: "InvalidProposal",
  });
  expect(readback.checks()).toBe(2);
  expect(journal.head()).toBe(head);
  expect(journal.read()).toBe(view);
  expect(journal.read().asset(selection.source)).toBe(body);
  expect(journal.batches(undefined, 8)).toHaveLength(1);
});
