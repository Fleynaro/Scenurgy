import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import {
  DetailResidency,
  planSurfaceDemand,
  surfaceOwner,
  sealNumericMeshBuffer,
  verifyExclusiveLayout,
} from "@scenurgy/generation";
import type {
  ContactRenderLayers,
  DetailUnit,
  DetailRef,
  DetailLease,
  DetailPriority,
} from "@scenurgy/generation";
import {
  buildCottageShell,
  buildHallShell,
  buildHallStair,
  cottageShellVersion,
  hallShellVersion,
  hallStairVersion,
  levelPavementVersion,
  materializeLevelPavement,
} from "@scenurgy/settlement-pack";
import { verifyTerrainPortal } from "@scenurgy/nature-pack";
import { WorldJournal } from "@scenurgy/world";
import type { MutationGrant, PlanarReservation, WorldEvent, WorldGenesis } from "@scenurgy/world";
import { chairFixture } from "../assets/chair-fixture";
import { fixture as rockFixture, build as buildRock } from "../nature/volume-fixture";

/** @param value - Test fixture spelling. @returns Valid persistent identity. */
export const id = (value: string) => parseDurableId(value, "");
const frame = id("town:frame"),
  promise = id("town:interior-obligation");
const houses = Array.from({ length: 64 }, (_, i) => id("house:" + String(i)));
const owner = id("house:0");
const roomName = parseLocalId("room", "");

/** Only a proved partition can be used as the interior promise. Shell-only neighbours get no room claim. */
const layout = {
  frame,
  usable: { min: [2, 1], max: [5, 5] },
  requires: [{ id: roomName, minSquareMillimetres: 12000000 }],
} as const;
const roomPlacement = { id: roomName, bounds: layout.usable };
const claimId = id("town:reserved-room");

/** @returns A real F11 World at revision one with a room promise and sixty-four distinct building owners. */
export async function townWorld() {
  const genesis: WorldGenesis = {
    world: id("town:world"),
    timeline: id("town:main"),
    catalog: "e".repeat(64),
    seed: parseWorldSeed(400),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  };
  const checked = verifyExclusiveLayout(layout, { frame, placements: [roomPlacement] });
  if (checked.kind !== "Witnessed") throw new Error("Fixture floor has no feasible layout");
  const witness = await canonicalHash({ scope: layout, layout: checked.layout });
  const reservation: PlanarReservation = {
    id: claimId,
    owner,
    obligation: promise,
    frame,
    catalog: genesis.catalog,
    verifiedRevision: 1,
    bounds: roomPlacement.bounds,
    witness,
  };
  const journal = new WorldJournal(genesis);
  const grant: MutationGrant = {
    world: genesis.world,
    timeline: genesis.timeline,
    continuity: id("town:story"),
    genesisTypes: ["town:Building"],
    subjectGenesis: [],
    destroyIds: [],
    roles: [],
    planarClaims: [{ owner, obligation: promise, frame, bounds: layout.usable }],
  };
  const attempt = journal.begin(
    { ...grant, catalog: genesis.catalog, commandId: id("town:genesis"), hash: witness },
    grant,
  );
  if (attempt.kind !== "Attempt") throw new Error("Expected a fresh town generation attempt");
  const events: WorldEvent[] = [
    ...houses.map((house) => ({
      kind: "Entity.Genesis" as const,
      entity: { id: house, types: ["town:Building"] },
    })),
    { kind: "Reservation.Claim", reservation },
  ];
  journal.commit(
    await journal.prepare(attempt.attempt, { events, bindings: {} }, async (candidate) => {
      const actual = candidate.after.reservation(claimId);
      if (!actual || !houses.every((house) => candidate.after.entity(house)?.status === "live"))
        return false;
      const observed = verifyExclusiveLayout(layout, {
        frame,
        placements: [{ id: roomName, bounds: actual.bounds }],
      });
      return (
        observed.kind === "Witnessed" &&
        (await canonicalHash({ scope: layout, layout: observed.layout })) === actual.witness
      );
    }),
  );
  return { genesis, journal, grant, reservation };
}

type Stream = Uint16Array | Uint32Array | Float32Array;
/** @param geometry - Actual registry result. @returns Typed CPU payload including UVs when present. */
function streams(geometry: GeometryBatch): Stream[] {
  return [
    geometry.positions,
    geometry.normals,
    geometry.indices,
    ...(geometry.mapping.kind === "uv0" ? [geometry.mapping.uv] : []),
  ];
}
/** @param mesh - Real settlement or nature output. @returns Both render and independently indexed contact bytes. */
function layers(mesh: ContactRenderLayers): Stream[] {
  return [...streams(mesh.geometry), mesh.collision.positions, mesh.collision.indices];
}

/**
 * Register scoped metadata and recipe readers without building any geometry. Only
 * the selected hall has interior declarations. The other sixty-three are shell-only.
 * @param world - Current or recovered authoritative journal.
 * @returns Independently addressable units, real provider call history and bounded streaming host.
 */
export async function townStream(world: WorldJournal) {
  const captured = world.snapshot();
  const chair = await chairFixture();
  const rock = rockFixture();
  const jobs = new Map<
    DurableId,
    { unit: DetailUnit; load: (signal: AbortSignal) => Promise<Stream[]> | Stream[] }
  >();
  const shellRefs: DetailUnit[] = [];
  const surfaceIndex = new Map<number, DetailUnit>();
  const calls: DurableId[] = [];
  /** @param name - Stable unit identity. @param entity - Persistent building owner.
   * @param requires - Directed dependencies that must be retained. @param edition - Immutable recipe inputs.
   * @param load - Real production provider. @param unitFrame - Frame of the verified recipe.
   * @returns Registered metadata. No provider preparation or build is invoked here. */
  async function register(
    name: string,
    entity: DurableId,
    requires: readonly DetailRef[],
    edition: unknown,
    load: (signal: AbortSignal) => Promise<Stream[]> | Stream[],
    unitFrame = frame,
  ): Promise<DetailUnit> {
    const key = id(name);
    const refs = requires.map(({ id, recipe }) => ({ id, recipe }));
    const recipe = await canonicalHash({
      key,
      owner: entity,
      catalog: captured.head.catalog,
      frame: unitFrame,
      edition,
      refs,
    });
    const unit = {
      id: key,
      recipe,
      owner: entity,
      frame: unitFrame,
      maxBytes: 256 * 1024,
      requires: refs,
    };
    jobs.set(key, { unit, load });
    return unit;
  }
  for (const [i, house] of houses.entries()) {
    const anchor = { frame, westMm: i * 128000, floorMm: 0, centerZmm: 0 };
    const shell = await register(
      "shell:" + String(i),
      house,
      [],
      { edition: i === 0 ? hallShellVersion : cottageShellVersion, anchor },
      () => layers(i === 0 ? buildHallShell(anchor) : buildCottageShell(anchor)),
    );
    shellRefs.push(shell);
    surfaceIndex.set(surfaceOwner([anchor.westMm / 1000, 0]).x, shell);
  }
  const selected = shellRefs[0];
  if (!selected) throw new Error("Missing registered hall");
  const slabRecipe = {
    frame,
    footprint: { minXmm: 2000, minZmm: 1000, maxXmm: 5000, maxZmm: 5000 },
    groundMm: 0,
    thicknessMm: 125,
  };
  const room = await register(
    "room:platform",
    owner,
    [selected],
    { version: levelPavementVersion, slabRecipe },
    () => {
      const slab = materializeLevelPavement(slabRecipe);
      if (!slab) throw new Error("Invalid measured slab");
      return layers(slab);
    },
  );
  const anchor = { frame, westMm: 0, floorMm: 0, centerZmm: 0 };
  const stair = await register(
    "floor:stair",
    owner,
    [selected],
    { version: hallStairVersion, anchor },
    () => layers(buildHallStair(anchor)),
  );
  const chairInput = { ...chair.input, feature: "town/selected/chair", frame };
  const furniture = await register(
    "room:chair",
    owner,
    [room],
    {
      catalog: chair.input.catalog,
      feature: chairInput.feature,
      seed: chairInput.seed,
      level: 0,
      params: chairInput.params,
    },
    async (signal) => {
      const prepared = await chair.operation.prepare(chairInput, { signal });
      if (prepared.kind !== "Witness") throw new Error("Missing chair recipe");
      const result = await chair.operation.build(
        {
          prepared: prepared.value,
          level: 0,
          budget: chair.input.budget,
          token: chair.input.token,
        },
        { signal },
      );
      if (result.kind !== "Witness") throw new Error("Missing chair geometry");
      return result.value.geometry.flatMap(streams);
    },
  );
  const sector = await register(
    "rock:sector",
    owner,
    [stair],
    { source: rock.q, portal: rock.p },
    () => {
      const mesh = buildRock(rock.q);
      if (verifyTerrainPortal(rock.q, rock.p, mesh).kind !== "Verified")
        throw new Error("Sector opening was not measured");
      return layers(mesh);
    },
    rock.q.frame,
  );
  const stream = new DetailResidency<readonly Stream[]>(
    {
      lookup: (key) => {
        const unit = jobs.get(key)?.unit;
        if (!unit || captured.view.entity(unit.owner)?.status !== "live") return undefined;
        if (unit.requires.length > 0 && !captured.view.reservation(claimId)) return undefined;
        return unit;
      },
      load: async (unit, signal) => {
        const job = jobs.get(unit.id);
        if (!job || job.unit.recipe !== unit.recipe) throw new Error("Missing verified recipe");
        calls.push(unit.id);
        const value = await job.load(signal);
        return { value, bytes: value.reduce((n, view) => n + view.byteLength, 0) };
      },
      // CPU-only typed arrays lose their final owner on release. No native GPU body is represented here.
      dispose: () => {},
    },
    { maxUnits: 80, maxReads: 160, maxRunning: 2, maxLeases: 8, maxBytes: 68 * 256 * 1024 },
  );
  /** @param refs - Exact independently owned roots. @param priority - Urgency from camera or occupied support.
   * @returns Real demand lease; fixture capacities are sized to admit the named workloads. */
  function acquire(
    refs: readonly DetailRef[],
    priority: DetailPriority,
  ): DetailLease<readonly Stream[]> {
    const result = stream.acquire(refs, priority);
    if (result.kind !== "Leased")
      throw new Error("Could not acquire fixture detail: " + result.reason);
    return result.lease;
  }
  // A surface demand supplies the exterior roots. The cell's index contains
  // shells only: neighbouring interior units use independent recipe addresses.
  const projection = planSurfaceDemand(
    { frame, min: { x: 0, z: 0 }, maxExclusive: { x: 128, z: 1 } },
    [...surfaceIndex.keys()].map((x) => ({ x, z: 0 })),
    0,
  );
  if (projection.kind !== "Planned") throw new Error("Fixture exterior scope was not planned");
  const visibleShells = projection.cells.flatMap((cell) => surfaceIndex.get(cell.x) ?? []);
  return {
    stream,
    acquire,
    visibleShells,
    shellRefs,
    selected,
    room,
    stair,
    furniture,
    sector,
    calls,
  };
}

/** @param buffers - Borrowed, resident CPU buffers. @returns Witness over the actual typed bytes for cold-replay comparison. */
export async function streamDigest(buffers: readonly Stream[] | undefined): Promise<string> {
  if (!buffers) throw new Error("Borrowed detail was not resident");
  return canonicalHash(await Promise.all(buffers.map(sealNumericMeshBuffer)));
}
