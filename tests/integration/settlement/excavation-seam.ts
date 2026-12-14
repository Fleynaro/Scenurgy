import { assert, expect } from "vitest";
import { parseDurableId, type Vec3 } from "@scenurgy/contracts";
import { verifyWalkJoint, type WalkMouth } from "@scenurgy/generation/routes/joint";
import { type SiteGeometry, type Cell } from "@scenurgy/settlement-pack";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import { siteFrame } from "@scenurgy/settlement-pack/specialists";
import type { reviewSignedDryPad } from "../../../apps/client/composition/site/excavation-review";
import { createGroundedTraversal } from "../../../apps/client/physics/traversal";
import { inFrontierBasis } from "../../../apps/client/rendering/site/frontier-basis";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import {
  readPlacedStockSurfaces,
  readSiteSurfaces,
} from "../../../apps/client/rendering/site/physical-surfaces";
import { withNativeContacts } from "../physics/native-contact-chamber";
import { fingerprint } from "./wet-rim";

type Preview = Extract<Awaited<ReturnType<typeof reviewSignedDryPad>>, { kind: "Measured" }>;
type Surface = WalkMouth["collision"];
const signal = new AbortController().signal;

/** Knock out one guest-side row of faces after readback. Leaving every
 * original vertex and the declared page bounds intact is intentional. */
function gap(mesh: Surface, axis: 0 | 2, plane: number) {
  const ids = mesh.indices;
  const keep = ids.filter((_, i) => {
    const k = i - (i % 3);
    for (let j = k; j < k + 3; j++)
      if (mesh.positions[3 * Number(ids[j]) + axis] === plane) return false;
    return true;
  });
  expect(ids.length - keep.length).toBe(6 * frontierSide);
  return { ...mesh, indices: keep };
}

/** @param candidate - A detached cut on exactly one reviewed page.
 * @param tier - One of the two verified gallery profiles.
 * @param peer - Original, unmodified neighbouring ground from the same
 * signed survey. Its support is read independently, never granted to
 * the replacement. The native oracle uses diagnostic owner labels only.
 * @returns Measured motion ticks in the small common physical frame. */
export async function crossPage(
  candidate: Preview,
  tier: "near" | "far",
  peer: { mesh: SiteGeometry; cell: Cell; offset: Cell },
) {
  const { item, cell } = candidate.record,
    { cut, body, exterior } = candidate.preview[tier];
  const {
    origin: [x, y, z],
    outward: [dx, dz],
  } = cut;
  const pitch = body.coverage.cellSize,
    axis = dx ? 0 : 2;
  expect(peer.cell).toEqual([cell[0] + dx, cell[1] + dz]);
  expect(peer.offset).toEqual([dx * frontierSide * pitch, dz * frontierSide * pitch]);
  // Far has no second ground lease. Use exactly the authoritative near
  // ground cook after independently comparing the visible exterior.
  expect(fingerprint(exterior)).toBe(fingerprint(candidate.preview.near.exterior));
  const ground = (g: SiteGeometry) =>
    readSiteSurfaces(g, { size: frontierSide, cellSize: pitch, placed: [] }, signal);
  const outside = await ground(candidate.preview.near.exterior),
    neighbour = await ground(peer.mesh);
  const shell = await readPlacedStockSurfaces(body, item, signal, 1_500_000);
  const trunk = outside?.contacts[0],
    next = neighbour?.contacts[0],
    cave = shell?.contacts[0];
  const here = exterior.batches[0],
    there = peer.mesh.batches[0];
  assert(trunk && next && cave && here && there && shell);
  expect(exterior.batches).toHaveLength(1);
  expect(peer.mesh.batches).toHaveLength(1);
  const basis = { origin: [0, 0] as Cell, shift: peer.offset };
  const contact = inFrontierBasis(next, basis),
    visible = inFrontierBasis({ ...there, owner: null }, basis);
  const at = (u: number, h: number): Vec3 => [x + dx * u, y + h, z + dz * u];
  const edge = (pitch * frontierSide) / 2,
    plane = at(edge, 0)[axis];
  const atMm = at(edge, 0).map((v) => v * 1000);
  const home: WalkMouth = {
    frame: siteFrame,
    axis: dx ? "x" : "z",
    at: [Number(atMm[0]), Number(atMm[1]), Number(atMm[2])],
    direction: dx + dz > 0 ? 1 : -1,
    widthMm: 1000,
    geometry: here,
    collision: trunk,
  };
  const guest: WalkMouth = {
    ...home,
    direction: home.direction === 1 ? -1 : 1,
    geometry: visible,
    collision: contact,
  };
  const joint = (q: WalkMouth) =>
    verifyWalkJoint(home, q, { widthMm: 1000, heightMm: 1800, reachMm: 1000 }, signal);
  expect(joint(guest)).toEqual({ kind: "Verified" });
  const broken = gap(contact, axis, plane);
  for (const stream of ["geometry", "collision"] as const) {
    const missing = stream === "geometry" ? gap(visible, axis, plane) : broken;
    expect(joint({ ...guest, [stream]: missing })).toMatchObject({
      kind: "Rejected",
      reason: "MissingSupport",
      stream,
      side: "destination",
    });
  }

  const source = parseDurableId(["frontier", ...cell].join(":"), "");
  const other = parseDurableId(["frontier", ...peer.cell].join(":"), "");
  const rock = parseDurableId("site:" + item.id, "");
  const corner = (base: number, op: (a: number, b: number) => number, h: number): Vec3 => [
    base * pitch + op(0, peer.offset[0]),
    h,
    base * pitch + op(0, peer.offset[1]),
  ];
  const covered = { min: corner(-3.5, Math.min, -8), max: corner(4.5, Math.max, 8) };
  const exercise = async (hole: boolean) => {
    const bodies = [
      { owner: other, contact: hole ? broken : contact },
      { owner: source, contact: trunk },
      { owner: rock, contact: cave },
    ];
    if (tier === "far") bodies.reverse();
    return withNativeContacts(
      { frame: siteFrame, covered, profile: { ...siteWalker, maxDistance: 16 }, bodies },
      (queries, { scene, domain }) => {
        for (const sign of [-1, 1]) {
          const d = edge + sign * 0.04;
          const hit = queries.ray(at(d, 0.2), at(d, -0.2));
          if (hole && sign > 0) expect(hit.kind).toBe("Miss");
          else expect(hit).toMatchObject({ kind: "Hit", owner: sign < 0 ? source : other });
        }
        let tick = 0;
        const now = () => ({ ...domain, tick });
        const walk = createGroundedTraversal(scene, now, siteWalker);
        const start = at(6 * pitch, 1.15);
        const owners = [other];
        try {
          assert(walk.reset(now(), start).kind === "Placed" && walk.snapshot()?.support === other);
          const steps = Math.round((7.15 * pitch) / siteWalker.stepMetres);
          for (const sign of [-1, 1]) {
            for (let i = 0; i < steps; i++) {
              ++tick;
              const move = walk.step(now(), [sign * dx, sign * dz]);
              if (hole && move.kind === "Blocked") {
                expect(move.reason).toBe("unsupported");
                expect(walk.snapshot()?.support).toBe(other);
                return tick;
              }
              if (move.kind !== "Moved") throw Error(JSON.stringify({ move, tick }));
              if (move.pose.support !== owners.at(-1)) owners.push(move.pose.support);
            }
            const pose = walk.snapshot();
            assert(pose);
            if (sign < 0) {
              assert(!hole && pose.support === rock && pose.centre[1] < y - 1.6);
              const [a, , c] = pose.centre;
              expect(queries.ray(pose.centre, [a, y + 5, c])).toMatchObject({
                kind: "Hit",
                owner: rock,
              });
              expect(shell.inspect(pose.centre, [0, 1, 0], 6)?.owner).toBe(item.id);
            } else {
              expect(pose.centre[0]).toBeCloseTo(start[0], 4);
              expect(pose.centre[2]).toBeCloseTo(start[2], 4);
            }
          }
          expect(owners).toEqual([other, source, rock, source, other]);
          return tick;
        } finally {
          walk.dispose();
        }
      },
    );
  };
  const ticks = await exercise(false);
  const refused = await exercise(true);
  expect(refused).toBeLessThan(ticks / 4);
  return { ticks, refused };
}
