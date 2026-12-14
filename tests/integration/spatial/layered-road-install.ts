import {
  author,
  canonicalJson,
  parseLocalId,
  parseSymbol,
  type GenerationDraft,
} from "@scenurgy/contracts";
import { GenerationCoordinator } from "@scenurgy/generation";
import {
  habitatSitePack,
  installSiteProviders,
  siteAuthority,
  siteContext,
  siteFrame,
  layeredRoadSitePack,
} from "@scenurgy/settlement-pack/specialists";
import { WorldJournal, WorldProtocol } from "@scenurgy/world";
import { layeredRoadExecution } from "../../../apps/client/rendering/site/transport/execute";
import { withMeasuredLaneOffers } from "../../../apps/client/rendering/site/transport/offer-policy";
import type { TransportGrant } from "../../../apps/client/rendering/site/transport/publication";
import {
  openRoadSource,
  type RoadSource,
  type RoadRecoveryPorts,
} from "../../../apps/client/rendering/site/transport/source";
import { climb, elevated, landing } from "./frontier-road-demand";
import { id, read, retain, type Sample } from "./frontier-road-source";

const signal = new AbortController().signal;

/** @param profile - Registered signed terrain and actual earlier street.
 * @param reverse - Flip the two legal offset footing costs before publication.
 * @param measureSeats - Discover footings from actual source surfaces instead of fixed offers.
 * @param preserveOneWay - Bind an explicit no-descent constraint in the exact host projection.
 * @returns The real World plus a fresh cold installation preferring the OTHER
 * footing. A new free choice would be legal, buildable and the wrong answer. */
export async function installedRoad(
  profile: Sample,
  reverse = false,
  measureSeats = false,
  preserveOneWay = false,
) {
  const kit = await installSiteProviders([habitatSitePack, layeredRoadSitePack]);
  const { journal, genesis } = await retain(profile, 0, 0.125, kit);
  const before = journal.head();
  const { world, timeline, catalog } = before;
  const old = await read(journal, profile, 0.125, kit);
  const source = {
    world,
    timeline,
    catalog,
    owner: old.retained.id,
    sourceRevision: before.revision,
    cell: old.cell,
    port: old.mouth.id,
  };
  const opened = await openRoadSource(journal, kit, source, signal);
  if (opened.kind !== "Ready") throw Error(canonicalJson(opened));
  const measure = (actual: RoadSource, prefer: boolean) => {
    const sheet = actual.surface(actual.landId, "ground");
    if (sheet.kind !== "Surface") return;
    return elevated(
      {
        ...old,
        frame: actual.frame,
        mouth: actual.mouth,
        land: {
          ...old.land,
          frame: sheet.frame,
          id: sheet.id,
          geometry: sheet.geometry,
          collision: sheet.collision,
        },
      },
      prefer,
    );
  };
  const shape = measure(opened.source, reverse);
  const pack = kit.metadata.packPin("roads");
  if (!pack || !shape) throw Error("Missing measured road host");
  const lane = (name: string) => parseLocalId("street." + name, "");
  const keys = ["up", "lip", "left", "right", "foot", "alternate"].map(lane);
  const fence: TransportGrant = {
    sourceOwner: source.owner,
    frame: opened.source.frame,
    continuity: siteContext.continuity,
    packageDigest: pack.digest,
    members: [
      climb,
      landing,
      shape.west.request.id,
      shape.east.request.id,
      shape.upper.request.id,
      shape.extra.request.id,
    ].map((owner, i) => {
      const kind = i < 2 ? "lane" : "bearing",
        role = keys[i];
      if (!role) throw Error("Missing member role");
      return {
        owner,
        kind,
        role,
        provider: parseSymbol("roads:build." + kind, ""),
        output: parseSymbol(i < 2 ? "roads:Lane" : "roads:Bearing", ""),
      };
    }),
    assignments: [
      keys.filter((k) => k !== lane("alternate")),
      keys.filter((k) => k !== lane("left")),
    ],
  };
  const project: RoadRecoveryPorts["project"] = ({ ir }, current) => {
    const [constraint, extra] = ir.constraints;
    if (
      !constraint ||
      extra ||
      constraint.strength !== "hard" ||
      constraint.expression.kind !== "call" ||
      constraint.expression.op !== "roads:crossing"
    )
      return;
    const [outlet, grade] = constraint.expression.args;
    if (
      outlet?.kind !== "literal" ||
      outlet.value !== source.port ||
      grade?.kind !== "literal" ||
      typeof grade.value !== "number"
    )
      return;
    const [ascent] = shape.demand.required;
    if (!ascent) return;
    return {
      source: { ...source, timeline: current.head.timeline },
      fence,
      demand: {
        ...shape.demand,
        gradePermille: grade.value,
        ...(preserveOneWay ? { forbidden: [{ from: ascent.to, to: ascent.from }] } : {}),
      },
    };
  };
  const surveyFor = (actual: RoadSource, prefer: boolean) => {
    // The earlier fixture still supplies an independent protected street
    // and existing explicit offers. This new host replaces only the latter.
    if (!measureSeats) return measure(actual, prefer)?.survey;
    const ground = shape;
    return withMeasuredLaneOffers(
      actual,
      ground.demand,
      ground.survey,
      [
        {
          lane: climb,
          widthMm: 1000,
          lengthMm: 2500,
          cap: 4,
          windows: [
            { firstMm: 2500, lastMm: 5000 },
            { firstMm: 25000, lastMm: 27500 },
          ],
          identify: (ordinal) => {
            const owner = [shape.west.request.id, shape.east.request.id][ordinal];
            return owner ? { id: owner, cost: ordinal } : undefined;
          },
        },
        {
          lane: landing,
          widthMm: 1000,
          lengthMm: 2500,
          cap: 4,
          windows: [{ firstMm: 2500, lastMm: 5000 }],
          identify: (ordinal) =>
            ordinal === 0 ? { id: shape.upper.request.id, cost: 0 } : undefined,
        },
      ],
      signal,
    );
  };
  const protocol = new WorldProtocol(journal, kit.metadata, {
    canGenerate: true,
    generation: siteAuthority(before, kit),
    read: { world, timeline, ...siteContext, entities: [], subjects: [], relations: [] },
  });
  const writer = layeredRoadExecution(journal, {
    site: kit,
    project: ({ ir, intent, head }, current) =>
      project({ ir, intent, priorRevision: head.revision }, current),
    survey: (actual) => surveyFor(actual, reverse),
  });
  const command = (role: string): GenerationDraft => ({
    schemaVersion: 1,
    op: "World.Generate",
    world,
    timeline,
    catalog,
    seed: before.seed,
    expectedRevision: before.revision,
    commandId: id(role),
    context: siteContext,
    scope: { frame: siteFrame, min: [0, -64, 0], max: [480, 256, 480], unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [],
    constraints: [author.require("span", "roads:crossing", source.port, 50)],
  });
  // Distinguish the semantic revision, append sequence and terminal cursor.
  const skipped = await protocol.handle(command("ignored"));
  if (skipped.kind !== "GenerationPending") throw Error("Missing historical ticket");
  const grant = writer.authorize(skipped, journal.snapshot(), {});
  if (!grant || journal.begin(skipped.intent, grant).kind !== "Attempt")
    throw Error("Missing registered attempt");
  protocol.cancelGeneration(skipped.intent, {
    world,
    timeline,
    writerEpoch: before.writerEpoch,
    commandId: skipped.intent.commandId,
  });
  const result = await new GenerationCoordinator(protocol, journal, writer).handle(
    command("built"),
    signal,
  );
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const { revision, commandCursor } = journal.head();
  const scope = { world, timeline, catalog, owner: source.owner, revision, commandCursor };
  const saved = journal.captureRootCheckpoint();
  const ports: RoadRecoveryPorts = {
    site: await installSiteProviders([layeredRoadSitePack, habitatSitePack]),
    project,
    survey: (actual) => surveyFor(actual, !reverse),
  };
  const cold = (checkpoint = saved) => WorldJournal.recover(genesis, structuredClone(checkpoint));
  return {
    journal,
    genesis,
    saved,
    cold,
    ports,
    scope,
    source,
    fence,
    shape,
    survey: opened.source.survey,
  };
}
