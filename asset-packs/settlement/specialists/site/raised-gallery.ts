import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { SubtractiveVolume, TerrainPortal, VolumeSurface } from "@scenurgy/nature-pack";
import { siteRangeBehavior } from "../../builders/site/optics";
import { sitePalette } from "../../builders/site/palette";
import type { SitePoint } from "../../builders/site/stream";
import { sameRaisedSocket, type RaisedSocket } from "../../site/raised-socket";
import { cavernSitePack } from "./cavern";
import type { SiteProviderLink, SiteProviderPack } from "./installation";

/** @param sillM - Relative to this stock's *own* surveyed foundation.
 * @param insideCells - Demanded indoor walk after the cliff face (half metres).
 * @returns An opt-in successor of Hollow. A natural solid is mounted on an
 * ordinary graded parcel. Its one subtractive grant is body-local: it never
 * deletes terrain or borrows a neighbour's access, ground cut or headroom. */
export async function raisedGallerySitePack(
  sillM: number,
  insideCells = 8,
): Promise<SiteProviderPack> {
  if (
    !Number.isFinite(sillM) ||
    sillM < 2 ||
    sillM > 7 ||
    !Number.isSafeInteger(insideCells) ||
    insideCells < 4 ||
    insideCells > 12
  )
    throw RangeError("Unsupported raised terrain envelope");
  const { SubtractiveVolumeBuilder, verifyTerrainWalk, volumeLimits } = await import(
    "@scenurgy/nature-pack"
  );
  const version = "1.2.0-" + String(insideCells);
  // Work in the native voxel coordinates of the landing. A non-integral
  // absolute bearing must never be rounded onto this private lattice.
  const outside = 3,
    floor = Math.ceil(2 * sillM),
    head = 6,
    nx = 9,
    ny = floor + head + 4,
    nz = outside + insideCells + 2,
    gate = nz - outside;
  const domain = {
    frame: parseDurableId("hollow:ledge", ""),
    originMm: [-2250, -500 * floor, -500 * nz],
    cellMm: 500,
    size: [nx, ny, nz],
    // Keep a solid parapet beyond each jamb. Stepped shoulders preserve at least
    // two cells of actual cover above the void, including the far dead end.
    columns: Array.from({ length: nx * nz }, (_, i) => {
      const z = Math.floor(i / nx),
        x = i % nx,
        rim = Math.min(x, nx - 1 - x);
      if (z >= gate) return rim === 0 ? floor + 2 : floor;
      return ny - Math.max(0, 3 - rim, 2 - z, 2 + z - gate);
    }),
    // Leave an extra half metre to turn around before the closed back wall.
    voids: [{ min: [2, floor, 1], max: [7, floor + head, gate] }],
    protected: [{ min: [0, 0, 0], max: [nx, floor, nz] }],
    protectedComplete: true,
  } satisfies Omit<SubtractiveVolume, "sourcePin">;
  const field: SubtractiveVolume = { ...domain, sourcePin: await canonicalHash(domain) };
  const passage: TerrainPortal = {
    axis: "z",
    direction: -1,
    gate,
    outsideCells: outside,
    insideCells,
    acrossMin: 2,
    widthCells: 5,
    floor,
    headroomCells: head,
  };
  const socket: RaisedSocket = Object.freeze({
    contract: "opposed-upper/v1",
    side: 1,
    x: 0,
    y: sillM,
    width: 2.5,
    height: 3,
  });
  const length = (insideCells + outside) * 0.5;
  const verified = (mesh: VolumeSurface) => {
    const walk = verifyTerrainWalk(field, passage, mesh);
    return (
      walk.kind === "Verified" &&
      walk.fromMm.every((v) => v === 0) &&
      walk.toMm[0] === 0 &&
      walk.toMm[1] === 0 &&
      walk.toMm[2] === -1000 * length &&
      walk.metrics.clearWidthMm === socket.width * 1000 &&
      walk.metrics.headroomMm === socket.height * 1000 &&
      walk.metrics.minCoverMm >= 1000
    );
  };
  // Compile once per bounded installation. The original welded contacts and
  // the projected Site contacts need not use the same diagonal; BOTH must
  // reconstruct the same solid. Never substitute this first proof for delivery.
  const built = new SubtractiveVolumeBuilder().build(field);
  if (built.kind !== "Built" || !verified(built.mesh))
    throw RangeError("Unverified Nature receiver");
  const native = built.mesh;
  const { positions, indices, normals } = native.geometry;
  const parts: string[] = [];
  if (
    positions.length % 12 ||
    positions.length > volumeLimits.faces * 12 ||
    indices.length !== positions.length / 2
  )
    throw RangeError("Invalid Nature boundary extent");
  for (let i = 0; i < positions.length; i += 12) {
    const x = Math.min(Number(positions[i]), Number(positions[i + 6])),
      y = Number(positions[i + 1]),
      z = Math.min(Number(positions[i + 2]), Number(positions[i + 8]));
    const up = normals[i + 1];
    const onPath = up === 1 && y === 0 && x >= -1.25 && x < 1.25;
    parts.push(
      onPath
        ? z >= -outside / 2
          ? "rock.walk.lip"
          : x === -0.25 && z === -length
            ? "rock.walk.end"
            : "rock.walk.deck"
        : up === 1
          ? "rock.cap"
          : up === -1
            ? y === 3
              ? "rock.soffit"
              : "rock.base"
            : "rock.wall",
    );
  }
  const row: SiteProviderLink = {
    form: "hollow:RockLedge",
    type: "hollow:RockLedge",
    provider: "hollow:carveLedge",
    version,
    services: [],
    width: 3,
    depth: 3,
    parcel: { widthM: 8, depthM: Math.max(8, nz / 2 + 1) },
    floors: 1,
    maxFloors: 1,
    water: false,
    entrance: false,
    useApproach: false,
    verifySlots: "native/v1",
    raisedSocket: socket,
    build(frame, item, _width, depth, seed) {
      const palette = sitePalette(item.style, seed);
      for (const [k, part] of parts.entries()) {
        const points: SitePoint[] = [];
        for (let i = k * 12; i < (k + 1) * 12; i += 3)
          points.push(
            frame.point([
              Number(positions[i]),
              Number(positions[i + 1]) + sillM,
              Number(positions[i + 2]) + depth / 2,
            ]),
          );
        frame.mesh.face(
          frame.owner,
          part,
          "stone",
          part.startsWith("rock.walk.") ? palette.cut : palette.stone,
          points,
          undefined,
          undefined,
          undefined,
          { kind: "opaque" },
          true,
        );
      }
    },
    verify(item, mesh, installed) {
      const b = mesh.batches[0];
      if (
        !sameRaisedSocket(socket, installed) ||
        item.floors !== 1 ||
        mesh.owners.length !== 1 ||
        mesh.owners[0]?.id !== item.id ||
        mesh.batches.length !== 1 ||
        !b ||
        b.material !== "stone" ||
        b.positions.length !== positions.length ||
        b.indices.length !== indices.length ||
        b.normals.length !== positions.length ||
        b.parts.length > parts.length
      )
        return false;
      let seen = 0;
      for (const run of b.parts) {
        const slot = siteRangeBehavior(b, run);
        if (
          !slot.opaque ||
          !slot.solid ||
          run.owner !== item.id ||
          run.firstFace !== seen ||
          run.faceCount < 2 ||
          run.faceCount % 2 ||
          seen + run.faceCount > indices.length / 3
        )
          return false;
        for (let i = 0; i < run.faceCount; i += 2)
          if (parts[(seen + i) / 2] !== run.part) return false;
        seen += run.faceCount;
      }
      if (seen !== indices.length / 3 || !b.indices.every((v, i) => v === indices[i])) return false;
      // Invert the actual Float32 encoding using an injective, bounded lookup.
      // Subtract-and-round would allow a displaced floor at a different altitude.
      const axes = [0, sillM, (item.depth * mesh.coverage.cellSize) / 2].map((offset, a) => {
        const local = new Map<number, number>();
        for (let i = 0; i <= Number(field.size[a]); i++) {
          const coordinate = (Number(field.originMm[a]) + i * field.cellMm) / 1000;
          const key = Math.fround(coordinate + offset);
          if (local.has(key)) return;
          local.set(key, coordinate);
        }
        return local;
      });
      const recovered = new Float32Array(b.positions.length);
      for (const [i, packed] of b.positions.entries()) {
        const coordinate = axes[i % 3]?.get(packed);
        if (coordinate === undefined || coordinate !== positions[i]) return false;
        recovered[i] = coordinate;
      }
      // All delivered triangles are independently confirmed solid and opaque.
      // Hence this actual index stream (not the precompiled collision proxy)
      // is the receiver's mechanical input as well as its rendered boundary.
      return verified({
        ...native,
        geometry: {
          ...native.geometry,
          positions: recovered,
          normals: b.normals,
          indices: b.indices,
        },
        collision: { positions: recovered, indices: b.indices },
      });
    },
  };
  return {
    ...cavernSitePack,
    version,
    symbols: [
      ...cavernSitePack.symbols,
      { kind: "type", id: row.type, label: "Raised natural rock gallery" },
      {
        kind: "provider",
        id: row.provider,
        label: "Carve a covered ledge into a dry rock body",
        outputs: [row.type],
      },
    ],
    recipes: [...cavernSitePack.recipes, row],
    usage: {
      ...cavernSitePack.usage,
      [row.type]:
        "A blind sheltered gallery. Requires an opposing elevated aperture on the same survey; never cuts the ground.",
    },
  };
}
