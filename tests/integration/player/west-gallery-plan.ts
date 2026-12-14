import { writeFile } from "node:fs/promises";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

const ink = "#152f36",
  jade = "#186760",
  indigo = "#34578d";

/** @param mesh - The checked near stream, in native X/Z metres. Fixed
 * framing for this specific saved survey, north (-Z) up. Project each
 * issued floor triangle: no lot bounds, connectivity hints or invented
 * hallway centre lines. Letters sit on the actual node fan vertices.
 * Only the labels, legend and framing are hand-placed. */
export function westGalleryPlan(mesh: SiteGeometry) {
  const fills = { ground: jade, upper: indigo, street: "#947b59", odd: "#ce6a32", even: "#fdb575" };
  const paths = { ground: "", upper: "", street: "", odd: "", even: "" };
  const labels = new Map<string, string>();
  const floors = new Set<number>();
  const steps = new Set<string>();
  const px = (n: number) => String(Number(n.toFixed(2)));
  for (const b of mesh.batches)
    for (const item of b.parts) {
      const street = item.owner === null && item.part === "path";
      const tread = /\.bay\.(\d+)\.tread\.deck$/u.exec(item.part);
      if (
        !street &&
        !tread &&
        !item.part.endsWith(".floor.deck") &&
        item.part !== "link.entry.approach"
      )
        continue;
      const floor = /^cell\.n_([a-z])\.floor\.deck$/u.exec(item.part)?.[1];
      if (tread) steps.add(item.part);
      const end = 3 * (item.firstFace + item.faceCount);
      for (let i = item.firstFace * 3; i < end; i++) {
        const k = 3 * Number(b.indices[i]),
          p = b.positions;
        const x = px(630 + 10 * Number(p[k])),
          z = px(582 + 10 * Number(p[k + 2])),
          y = Number(p[k + 1]);
        const layer = street
          ? "street"
          : tread
            ? Number(tread[1]) % 2
              ? "odd"
              : "even"
            : y > 1
              ? "upper"
              : "ground";
        paths[layer] += (i % 3 === 0 ? "M" : "L") + x + " " + z + (i % 3 === 2 ? "Z" : "");
        if (floor && i === 3 * item.firstFace) {
          floors.add(y);
          labels.set(
            String(item.owner) + floor,
            `<text x="${x}" y="${z}" dy="7">${floor.toUpperCase()}</text>`,
          );
        }
      }
    }
  const levels = [...floors];
  if (
    labels.size !== 13 ||
    levels.length !== 2 ||
    steps.size !== 31 ||
    mesh.detail !== "near" ||
    !paths.street
  )
    throw Error("Reframe gallery plan");
  const rise = (Math.max(...levels) - Math.min(...levels)).toFixed(3);
  const tiles = (Object.keys(paths) as (keyof typeof paths)[])
    .map(
      (k) => `<path fill="${fills[k]}" stroke="${fills[k]}" stroke-width="0.38" d="${paths[k]}"/>`,
    )
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1460 1200" width="1460" height="1200">
<title>West-facing gallery · measured floors after Continue</title>
<desc>Two entries connected by the generated street. A flight of ${String(steps.size)} steps leads to a six-room loop with a side chamber.</desc>
<defs><pattern id="grid" width="100" height="100" patternUnits="userSpaceOnUse">
<path fill="none" d="M0 100V0H100" stroke="#e1e3dc" stroke-width="1.25"/></pattern></defs>
<rect width="1460" height="1200" fill="#f8f7f1"/>
<rect width="1460" height="1200" fill="url(#grid)"/>
${tiles}
<g font-family="DejaVu Sans,sans-serif" fill="${ink}" font-size="20">
<g font-weight="bold" fill="white" text-anchor="middle">${Array.from(labels.values()).join("")}</g>
<text x="438" y="106" font-size="19" fill="${jade}" letter-spacing="3" font-weight="bold">SCENURGY    /    ROOMS 1.12    /    SEED 421711</text>
<text x="438" y="188" font-weight="bold" font-size="66">West-facing gallery</text>
<text x="441" y="237" font-size="24">13 named rooms in two buildings, linked by a graded street</text>
<path stroke="#c9cec5" d="M440 283H1284"/>
<g font-size="22" font-weight="bold">
<rect fill="${jade}" x="440" y="322" width="24" height="24"/><text x="478" y="343">Ground floor</text>
<rect fill="#ce6a32" x="700" y="322" width="24" height="24"/><text x="738" y="343">${String(steps.size)} steps</text>
<rect fill="${indigo}" x="912" y="322" width="24" height="24"/><text x="950" y="343">Upper floor  +${rise} m</text>
</g>
<g font-size="24" font-weight="bold">
<text x="440" y="442">01</text><text x="440" y="521">02</text><text x="440" y="600">03</text></g>
<g font-size="23">
<text x="502" y="442">Inside the annex, go left at Z for B or via A and C to E.</text>
<text x="502" y="521">Retrace to the street. Turn left and follow the paving.</text>
<text x="502" y="600">Climb to J. Both arms lead to U. Branch off at T for K.</text></g>
<g font-weight="bold" font-size="21">
<path d="M162 738L204 688H221M190 348H256M1015 984V922H1085M1270 892V759H1184" stroke="${ink}" fill="none" stroke-width="2"/>
<circle cx="162" cy="738" r="7" fill="#f8f7f1" stroke="${ink}" stroke-width="3"/>
<text x="233" y="695">Start here, facing north</text>
<text x="268" y="355">Annex</text>
<text x="1098" y="929">Gallery</text>
<text x="1167" y="765" text-anchor="end">Upper loop</text>
<path d="M1357 138V65l-10 22m10 -22 10 22" fill="none" stroke="${ink}" stroke-width="3"/>
<text x="1348" y="53">N</text></g>
<path fill="none" stroke="${ink}" stroke-width="4" d="M68 1088v12h100v-12"/>
<text x="186" y="1106">10 m</text>
<text x="68" y="1166" fill="#49665f" font-size="19">Cold mesh · floor surfaces only · walls, roofs and furnishings omitted · letters are local to each building</text>
</g></svg>\n`;
}

export async function writeWestGalleryPlan(mesh: SiteGeometry) {
  await writeFile("tests/integration/player/west-gallery.svg", westGalleryPlan(mesh));
}
