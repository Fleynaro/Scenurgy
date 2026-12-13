import { writeFile } from "node:fs/promises";
import type { Vec3 } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

type Point = readonly [number, number];
const px = (n: number) => String(Number(n.toFixed(2)));

/** @param mesh - Unmodified near packet after cold replay.
 * @param path - Outbound, supported Havok capsule centres in the unwrapped
 * survey frame. @param owner - Cleft id in the source request. The upper
 * and lower galleries have the same owner but are separated vertically.
 * @returns Resolves after writing the CPU diagnostic only. The section is
 * deliberately specific to this camera, not a generator or stored route. */
export async function writeRiftSection(mesh: SiteGeometry, path: readonly Vec3[], owner: string) {
  const [start, upper, east, south, west, lower] = [0, 436, 522, 608, 694, 780].map((i) => path[i]);
  if (
    mesh.detail !== "near" ||
    !start ||
    !upper ||
    !east ||
    !south ||
    !west ||
    !lower ||
    path.length !== 781
  )
    throw Error("Reframe rift walk");

  const x = (p: number) => px(110 + (p - start[0]) * 24);
  const y = (p: number) => px(353 + (25 - p) * 24);
  const marks = { ground: "", rock: "", shelf: "" };
  // Slice the accepted triangles in the initial walking plane. Nudge by
  // 20 micrometres to disambiguate vertices on coplanar edges. The white
  // line is real mantle or ground; no interpolated contour is added.
  const z = start[2] + 0.00002;
  for (const batch of mesh.batches)
    for (const r of batch.parts) {
      if (r.owner !== owner && !(r.owner === null && r.part === "ground")) continue;
      const channel =
        r.part === "ground" || r.part === "mantle"
          ? "ground"
          : r.part === "approach" || r.part.endsWith("floor")
            ? "shelf"
            : "rock";
      const { positions: p, indices } = batch;
      for (let t = 3 * r.firstFace; t < 3 * (r.firstFace + r.faceCount); t += 3) {
        const cut: Point[] = [];
        for (let j = 0; j < 3; j++) {
          const a = 3 * Number(indices[t + j]),
            b = 3 * Number(indices[t + ((j + 1) % 3)]);
          const u = Number(p[a + 2]),
            v = Number(p[b + 2]);
          if (u > z === v > z) continue;
          const h = (z - u) / (v - u);
          const mix = (axis: number) => Number(p[a + axis]) * (1 - h) + Number(p[b + axis]) * h;
          cut.push([mix(0), mix(1)]);
        }
        const [a, b] = cut;
        if (!a || !b || Math.min(a[0], b[0]) > east[0] + 4 || Math.max(a[0], b[0]) < start[0] - 2)
          continue;
        marks[channel] += "M" + x(a[0]) + " " + y(a[1]) + "L" + x(b[0]) + " " + y(b[1]);
      }
    }
  if (!marks.shelf || !marks.rock || !marks.ground) throw Error("Incomplete cut");
  // The final arm returns to the same X,Z across the viewing plane. Its
  // off-plane points belong only in the plan, not a fictitious vertical shaft.
  const trace = path
    .filter((p) => Math.abs(p[2] - z) < 0.001)
    .map((p) => "M" + x(p[0]) + " " + y(p[1]) + "h.01")
    .join("");
  const hor = (p: Vec3) => px(1110 + (p[0] - upper[0]) * 23);
  const ver = (p: Vec3) => px(686 + (p[2] - upper[2]) * 23);
  const loop = path
    .slice(436)
    .map((p) => "M" + hor(p) + " " + ver(p) + "h.01")
    .join("");
  const rise = upper[1] - lower[1];
  const grade = (p: Vec3) => p[1].toFixed(2) + " m";
  const stepLabel = (p: Vec3) =>
    `<circle cx="${hor(p)}" cy="${ver(p)}" r="6" stroke="#091926" stroke-width="3" fill="#40e8b8"/>`;
  const panel = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="990" viewBox="0 0 1600 990" font-family="DejaVu Sans,sans-serif" fill="#f4f7fa">
<title>Mountain cleft · restored near mesh and supported outbound Havok centres</title>
<rect width="1600" height="990" fill="#0b1825"/>
<text x="68" y="52" font-size="19" fill="#59eabd">SCENURGY  /  MOUNTAIN CLEFT</text>
<text x="1532" y="52" font-size="19" text-anchor="end" fill="#b6c8d8">CPU section · near LOD · seed 763696</text>
<text x="66" y="116" font-size="43" font-weight="bold">The lower gallery passes beneath the upper one</text>
<text x="68" y="160" font-size="22" fill="#b6c8d8">West to east at Z = ${start[2].toFixed(1)} m. Both axes use the same scale. The last segment crosses this plane.</text>
<defs><clipPath id="cut"><rect x="92" y="192" width="1440" height="403"/></clipPath></defs>
<g stroke="#25384a" stroke-width="1" fill="#9bafc1" font-size="17" text-anchor="end">
${[30, 25, 20, 15].map((h) => `<path d="M92 ${y(h)}H1532"/><text x="80" y="${y(h)}" dy="6" stroke="none">${String(h)} m</text>`).join("\n")}
</g>
<g fill="none" clip-path="url(#cut)" stroke-linejoin="round" stroke-linecap="round">
<path stroke="#bacbdb" stroke-width="2.8" d="${marks.ground}"/>
<path stroke="#ffbb71" stroke-width="2.5" d="${marks.rock}"/>
<path stroke="#ffbb71" stroke-width="3.5" d="${marks.shelf}"/>
<path stroke="#43e5b4" stroke-width="4.6" d="${trace}"/>
<path stroke="#9cb4c9" stroke-width="1.5" stroke-dasharray="4 6" d="M${x(upper[0])} ${y(upper[1])}V${y(lower[1])}"/>
</g>
${[start, upper, lower].map((p) => `<circle cx="${x(p[0])}" cy="${y(p[1])}" r="7" stroke-width="3" stroke="#0b1825" fill="#43e5b4"/>`).join("\n")}
<g font-size="19" fill="#e6f0fa">
<text x="110" y="${y(start[1] + 1.1)}">Road</text>
<path stroke="#9cb4c9" fill="none" d="M${x(lower[0])} ${y(lower[1] - 0.38)}v25H1050"/>
<text x="1038" y="${y(lower[1] - 0.38)}" dy="32" text-anchor="end">Lower gallery</text>
</g>
<g fill="#b6c8d8" font-size="19">
<path stroke="#bacbdb" stroke-width="3" d="M110 515h36"/><text x="160" y="522">Ground and mantle</text>
<path stroke="#ffbb71" stroke-width="3" d="M404 515h36"/><text x="454" y="522">Rock and walking surfaces</text>
<path stroke="#43e5b4" stroke-width="4" d="M110 553h36"/><text x="160" y="560">Supported capsule centres</text>
</g>
<path stroke="#435669" d="M68 614H1532"/>
<text x="68" y="676" font-size="28" font-weight="bold">Three bends below the ridge</text>
<g font-size="22" fill="#c1d1de">
<text x="68" y="725">After the road, walk straight into the cut. At the upper</text>
<text x="68" y="760">crossing, continue east. Take three right turns to reach</text>
<text x="68" y="795">the same map position on the lower floor.</text>
</g>
<text x="66" y="878" font-size="44" font-weight="bold" fill="#43e5b4">${rise.toFixed(2)} m</text>
<text x="258" y="875" font-size="23">between measured centres</text>
<text x="68" y="945" font-size="18" fill="#95afc4">Cold Continue · indexed mesh and Havok · not a viewport capture</text>
<g fill="none" stroke-linecap="round">
<path stroke="#9cb4c9" stroke-width="2" d="M869 686H1096"/>
<path stroke="#43e5b4" stroke-width="4.8" d="${loop}"/>
<path stroke="#43e5b4" stroke-width="3" d="M1200 678l11 8-11 8M1310 780l8 11 8-11M1227 901l-11-8 11-8M1102 802l8-11 8 11"/>
</g>
${[upper, east, south, west].map(stepLabel).join("\n")}
<g font-size="18" fill="#c1d1de">
<text x="867" y="671">From road</text>
<text x="1092" y="727" text-anchor="end">Upper ${grade(upper)}</text>
<text x="1092" y="758" text-anchor="end">Lower ${grade(lower)}</text>
<text x="1336" y="692">${grade(east)}</text>
<text x="1336" y="899">${grade(south)}</text>
<text x="1092" y="899" text-anchor="end">${grade(west)}</text>
<text x="1214" y="947" text-anchor="middle">Plan view · capsule heights above datum</text>
</g>
</svg>\n`;
  await writeFile("tests/integration/player/rift-section.svg", panel);
}
