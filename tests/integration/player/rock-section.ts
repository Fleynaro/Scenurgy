import { writeFile } from "node:fs/promises";
import type { Vec3 } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

type Cut = [number, number];
const pixel = (n: number) => String(Number(n.toFixed(1)));

/** @param mesh - Recovered, already accepted near packet.
 * @param path - Measured capsule centres from the approach to the blind terminal.
 * @param tower - Owner of both flights. @param rock - Independently supplied rock.
 * This diagnostic has a fixed camera for the checked two-turn walk. Never derive
 * the section from requested pitch, nominal reservations or a line graph. */
export async function writeRockSection(
  mesh: SiteGeometry,
  path: readonly Vec3[],
  tower: string,
  rock: string,
) {
  const first = path.find(([x]) => x > 0.001),
    last = path.at(-1);
  if (!first || !last || mesh.detail !== "near" || last[0] !== 8 || last[2] !== -43.25)
    throw Error("Reframe terminal view");
  const bend = -first[2],
    paths = { walls: "", steps: "", rock: "", walk: "" };
  // Station = x-z on this outbound walk. Clip each triangle at the appropriate
  // section, then trim at the two 90-degree mitres. A 20 micrometre lateral
  // offset avoids cutting exactly through a coplanar fan vertex.
  for (const [a, plane, min, max] of [
    [0, 0, 0, bend],
    [2, -bend, bend, bend + 8],
    [0, 8, bend + 8, 53.25],
  ] as const) {
    for (const batch of mesh.batches)
      for (const run of batch.parts) {
        if (run.owner !== rock && run.owner !== tower) continue;
        const row =
          run.owner === rock
            ? "rock"
            : /floor.deck|tread|riser/u.test(run.part)
              ? "steps"
              : "walls";
        const { positions: p, indices } = batch;
        for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
          const cut: Cut[] = [];
          for (let k = 0; k < 3; k++) {
            const j = 3 * Number(indices[i + k]),
              l = 3 * Number(indices[i + ((k + 1) % 3)]);
            const s = Number(p[j + a]),
              t = Number(p[l + a]),
              v = plane + 0.00002;
            if (s > v === t > v) continue;
            const interpolate = (axis: number) =>
              Number(p[j + axis]) +
              ((Number(p[l + axis]) - Number(p[j + axis])) * (v - s)) / (t - s);
            cut.push([interpolate(0) - interpolate(2), interpolate(1)]);
          }
          const [start, end] = cut.sort((u, v) => u[0] - v[0]);
          if (!start || !end || end[0] < min || start[0] > max) continue;
          const slope = end[0] === start[0] ? 0 : (end[1] - start[1]) / (end[0] - start[0]);
          const x = Math.max(min, start[0]),
            y = Math.min(max, end[0]);
          paths[row] +=
            point("M", x, start[1] + (x - start[0]) * slope) +
            point("L", y, end[1] + (y - end[0]) * slope);
        }
      }
  }
  for (const [x, y, z] of path) if (x - z >= 0) paths.walk += point("M", x - z, y) + "h0.01";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1600" height="905" viewBox="0 0 1600 905" font-family="DejaVu Sans,sans-serif" fill="#f4f8fa">
<title>Rock ledge: cross section of the saved near mesh and the measured outbound capsule positions</title>
<rect width="100%" height="100%" fill="#0b1623"/>
<text x="55" y="51" font-size="19" fill="#50e9c0">SCENURGY  /  LEVELS + NATURE</text>
<text x="55" y="106" font-size="40" font-weight="bold">Two flights to a covered rock ledge</text>
<text x="55" y="150" font-size="22" fill="#a7bece">Unfolded cross section after cold restore. The two 90° corners are shown in a single plane.</text>
<g id="cut" fill="none" stroke-linecap="round">
<path stroke="#7191b1" stroke-width="1.5" d="${paths.walls}"/>
<path stroke="#a1d4ff" stroke-width="2.2" d="${paths.steps}"/>
<path stroke="#ffc058" stroke-width="2" d="${paths.rock}"/>
<path stroke="#50e9c0" stroke-width="3" d="${paths.walk}"/>
</g>
<g font-size="19" fill="#a7bece"><text x="60" y="542">From entrance</text><text x="595" y="542">90°</text><text x="811" y="542">90°</text><text x="1275" y="542">6 m sill</text></g>
<path stroke="#ffc058" stroke-dasharray="4 7" d="M1300 225V520"/>
<path stroke="#395062" d="M55 572H1545M55 837H1545"/>
<text x="55" y="618" font-size="24">First flight  /  31 treads</text>
<text x="845" y="618" font-size="24">Transfer  /  exterior shelf and covered walk</text>
<clipPath id="f"><rect x="55" y="640" width="705" height="175"/></clipPath>
<clipPath id="r"><rect x="845" y="640" width="700" height="175"/></clipPath>
<g clip-path="url(#f)"><use xlink:href="#cut" transform="translate(-290 -96) scale(1.8)"/></g>
<g clip-path="url(#r)"><use xlink:href="#cut" transform="translate(-1180 182) scale(1.8)"/></g>
<g font-size="21"><text x="55" y="879" fill="#a1d4ff">Levels surfaces</text><text x="330" y="879" fill="#ffc058">Nature boundary</text><text x="675" y="879" fill="#50e9c0">Havok capsule centres · outbound</text><text x="1545" y="879" text-anchor="end" fill="#a7bece">CPU section · near LOD</text></g>
</svg>\n`;
  await writeFile("tests/integration/player/rock-section.svg", svg);
}
function point(command: string, station: number, height: number) {
  return `${command}${pixel(58 + 27 * station)} ${pixel(500 - 27 * height)}`;
}
