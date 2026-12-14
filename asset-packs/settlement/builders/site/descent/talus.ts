import { rock } from "@scenurgy/nature-pack/understory";
import { column, type Triangle } from "../cavern-check";
import { transplant } from "../nature";
import { noise, type Stock } from "../stream";

/** @param s - Owner-local right-handed frame (+Z points outside).
 * @param faces - Actual warped land facets, not an analytic grade.
 * @param half - Half the cut width. @param run - Length to the undisturbed seam.
 * @param seed - Same address at all tiers. @param budget - Fragment ceiling.
 * A few front shoulder leaders pin the scale of the opening. Erosion then
 * favours many smaller fragments, with a minority running up the crown.
 * A site fits the measured radial support disc or the fragment does not
 * exist. No standing room, contact or previous layer is erased to fit it. */
export function sowTalus(
  s: Stock,
  faces: readonly Triangle[],
  half: number,
  run: number,
  seed: number,
  budget: number,
) {
  const seats: { x: number; z: number; radius: number }[] = [];
  for (let i = 0; i < budget * 4 && seats.length < budget; ++i) {
    const draw = (lane: number) => noise(seed, i + 512, lane);
    const leader = i < 2;
    const scree = !leader && i < Math.floor(0.75 * budget);
    const crest = !leader && !scree && i % 5 === 0;
    const radius = leader
      ? 1.27 + 0.89 * draw(1)
      : scree
        ? 0.13 + 0.76 * draw(1) ** 2
        : 0.2 + 1.61 * draw(1) ** 2;
    const x =
      (i % 2 ? -1 : 1) *
      (1.19 + radius + draw(2) ** 1.6 * (leader ? 0.9 : scree ? 3.22 : half * 0.64));
    const z = crest
      ? -1.13 - radius - draw(3) * run * 0.51
      : radius + (leader ? 0.15 : 0.18 + draw(3) ** 2 * run * (scree ? 0.32 : 0.62));
    if (
      Math.abs(x) + radius >= half - 0.05 ||
      Math.abs(z) + radius >= run - 0.05 ||
      seats.some((q) => Math.hypot(x - q.x, z - q.z) < radius + q.radius)
    )
      continue;
    const y = column(faces, x, z, 6).floor;
    const height = Math.min(
      4.96 - y,
      radius * (leader ? 1.74 + 1.29 * draw(4) : 0.57 + 1.48 * draw(4)),
    );
    if (!Number.isFinite(y) || height < 0.15) continue;
    const source = rock.resident(
      {
        seed: 1 + Math.floor(draw(7) * 999998),
        burial: 0.77,
        rubble: 0,
        block: 0.38 + Math.floor(59 * draw(5)) / 100,
        base: 0x675d50,
        shade: 0x3d3630,
        patina: 0x514e37,
      },
      leader || radius > 1.15 ? 2 : 3,
    );
    // The resident reader maps the measured top and radial support, not a
    // guessed primitive. Its buried pole keys the fragment to the same grade
    // seen by the slope and edge checks. All of it is solid, not a decal.
    transplant(
      s.child([x, y - height * (0.18 + 0.12 * draw(8)), z], 6.28 * draw(6)),
      source,
      "talus:" + String(i) + ":",
      radius,
      height,
    );
    seats.push({ x, z, radius });
  }
}
