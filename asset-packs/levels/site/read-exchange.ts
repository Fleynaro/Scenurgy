import {
  siteRangeBehavior,
  type SiteGeometry,
  type SiteItem,
  type UpperSocket,
} from "@scenurgy/settlement-pack";
import { curved, fans, reachable } from "./branches";
import { acceptStepFace } from "./read-steps";
import { point } from "./readback";

export const crossing = "transfer";

/** @param mesh - Local, single-owner delivered tier.
 * @param item - Resolved owner. @param source - Exact floor identity.
 * @param port - Immutable installed profile.
 * @returns Evidence from the named landing through the last two real
 * triangles. Agreement within a walking tolerance is insufficient at
 * the outer lip: both opposed edge vertices must match bit for bit. */
export function receives(mesh: SiteGeometry, item: SiteItem, source: string, port: UpperSocket) {
  const { x, side, width } = port,
    step = mesh.coverage.cellSize;
  const y = Math.fround(port.y),
    end = (side * item.depth * step) / 2;
  const fan = fans(mesh, /^cell\.((?!core\.)[^.]+)\.floor\.deck$/u)?.get(source);
  if (
    !fan ||
    curved(fan) !== false ||
    fan.at[0] !== x ||
    fan.at[1] !== y ||
    mesh.owners.length !== 1 ||
    mesh.owners[0]?.id !== item.id ||
    mesh.bounds.min[1] !== 0 ||
    (side === 1 ? mesh.bounds.max[2] : mesh.bounds.min[2]) !== end
  )
    return false;
  const lip = side * Math.max(...fan.rim.map((p) => side * p[2]));
  if ((end - lip) * side < 0.5) return false;
  const panel = {
    x: x - width / 2,
    X: x + width / 2,
    z: Math.min(lip, end),
    Z: Math.max(lip, end),
    y,
    Y: y,
    landing: false,
    seen: 0,
  };
  const crown = Math.fround(port.y + port.height);
  const roof = { ...panel, y: crown, Y: crown };
  // Read the actual cheek panels down to grade. Rotate vertical faces
  // (z,y) into the step reader's (x,z) chart; opposite banks need
  // opposite winding. Missing one triangle on either half is a gap.
  const cheek = () => ({ ...panel, x: panel.z, X: panel.Z, z: 0, Z: y, y: 0, Y: 0 });
  const left = cheek(),
    right = cheek();
  const base = "link." + crossing;
  const deck = base + ".bay.0.floor.deck";
  const soffit = base + ".bay.0.ceiling.wall";
  const wall = base + ".base";
  const floor = "cell." + source + ".floor.deck";
  for (const batch of mesh.batches)
    for (const span of batch.parts) {
      const slot = span.part;
      if (slot !== floor && slot !== deck && slot !== soffit && slot !== wall) continue;
      const { solid, opaque } = siteRangeBehavior(batch, span);
      if (!solid || !opaque) return false;
      if (slot === floor) continue;
      for (let i = span.firstFace * 3; i < 3 * (span.firstFace + span.faceCount); i += 3) {
        const tri = [point(batch, i), point(batch, i + 1), point(batch, i + 2)];
        const bank = tri[0]?.[0];
        const plate =
          slot === soffit ? roof : slot === deck ? panel : bank === panel.x ? left : right;
        if (slot === wall) {
          if ((bank !== panel.x && bank !== panel.X) || tri.some((p) => p[0] !== bank))
            return false;
          for (const [j, [, b, c]] of tri.entries()) tri[j] = [c, 0, b];
        }
        if (plate === left || plate === roof) tri.reverse();
        if (
          tri.some(
            ([a, b, c]) =>
              b !== plate.y || (a !== plate.x && a !== plate.X) || (c !== plate.z && c !== plate.Z),
          ) ||
          !acceptStepFace(plate, tri)
        )
          return false;
      }
    }
  return (
    [panel, roof, left, right].every((p) => p.seen === 15) &&
    reachable(crossing, fan.at, [x, y, end], mesh, source, null)
  );
}
