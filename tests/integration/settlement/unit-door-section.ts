import { writeFile } from "node:fs/promises";
import type { Vec3 } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

export interface DoorElevation {
  mesh: SiteGeometry;
  moves: number;
  sill: Vec3;
  /** One displayed point per pair of successful, opposite-side assertions. */
  rays: { from: Vec3; hit: boolean }[];
}

const pixel = (n: number) => String(Number(n.toFixed(1)));

/** @param rows - The two cold near packets after both round trips.
 * @param owner - Actual apartment. @param slot - One partition opening.
 * Emits a technical elevation, not a mock view or Babylon screenshot.
 * The shutter fan is the single-sided contact set. Its reverse winding
 * occupies the same plane and would double the count. Thin ribs and
 * switch pads are optical context, not extra contact samples. */
export async function writeDoorSection(
  rows: readonly DoorElevation[],
  owner: string,
  slot: string,
) {
  if (rows.length !== 2) throw Error("Expected one closed and one open installation");
  const panels = rows
    .map(({ mesh, moves, sill: [x, y, z], rays }, index) => {
      const layer = { wall: "", leaf: "", slat: "", rim: "", housing: "", button: "" };
      const X = (u: number) => pixel(305 + (u - x) * 162),
        Y = (v: number) => pixel(448 - (v - y) * 162);
      let faces = 0;
      for (const batch of mesh.batches)
        for (const run of batch.parts) {
          if (run.owner !== owner || !run.part.startsWith(slot)) continue;
          const name = run.part.slice(slot.length);
          const key =
            name === "door.shutter.0.wall"
              ? "leaf"
              : name.endsWith(".wall")
                ? "wall"
                : name.startsWith("door.shutter.slat.")
                  ? "slat"
                  : name === "rib.rib"
                    ? "rim"
                    : name.endsWith(".button.button")
                      ? "button"
                      : name.endsWith(".housing.rib")
                        ? "housing"
                        : undefined;
          if (!key) continue;
          const { positions: p, indices } = batch;
          for (let i = 3 * run.firstFace; i < 3 * (run.firstFace + run.faceCount); i += 3) {
            const a = 3 * Number(indices[i]),
              b = 3 * Number(indices[i + 1]),
              c = 3 * Number(indices[i + 2]);
            // Sight along -Z. Only the front switch and rib silhouettes:
            // no shapes invented for the second bank or behind this wall.
            if ([a, b, c].some((k) => Number(p[k + 2]) < z - 0.00001)) continue;
            // Opposite faces of a whole switch box project to the
            // same polygon. Keep one winding so SVG fill cannot cancel.
            if (key === "housing" || key === "button") {
              const dx = (k: number) => Number(p[k]) - Number(p[a]);
              const dy = (k: number) => Number(p[k + 1]) - Number(p[a + 1]);
              if (dx(b) * dy(c) <= dx(c) * dy(b)) continue;
            }
            const point = (k: number) => X(Number(p[k])) + " " + Y(Number(p[k + 1]));
            layer[key] += "M" + point(a) + "L" + point(b) + "L" + point(c) + "Z";
            if (key === "leaf") faces++;
          }
        }
      const closed = faces > 0,
        tint = closed ? "#ffb86f" : "#57dfc0";
      if (
        mesh.detail !== "near" ||
        !layer.button ||
        !layer.rim ||
        !layer.wall ||
        closed !== (index === 0) ||
        rays.length !== 9 ||
        rays.some((r) => r.hit !== closed)
      )
        throw Error("Reframe retained aperture");
      const points = rays
        .map(({ from: [u, v] }) => `<circle cx="${X(u)}" cy="${Y(v)}" r="8"/>`)
        .join("");
      return `<g transform="translate(${index === 0 ? "56" : "734"} 188)">
<text font-size="29" font-weight="bold" fill="${tint}">${closed ? "Closed shutter" : "Open passage"}</text>
<text x="610" text-anchor="end" font-size="21" fill="#b2c7d6">${String(faces)} leaf contact faces</text>
<clipPath id="p${String(index)}"><rect y="29" width="610" height="419" rx="4"/></clipPath>
<g clip-path="url(#p${String(index)})" stroke-linejoin="round">
<rect y="29" width="610" height="419" fill="url(#grid)"/>
<path fill="#304862" stroke="#304862" d="${layer.wall}"/>
<path fill="#774933" stroke="#b67d51" stroke-width="1.4" d="${layer.leaf}"/>
<path fill="#d69c67" stroke="#d69c67" d="${layer.slat}"/>
<path fill="#88a6bb" stroke="#88a6bb" d="${layer.rim}"/>
<path fill="#102337" stroke="#102337" d="${layer.housing}"/>
<path fill="#dce7ee" stroke="#dce7ee" d="${layer.button}"/>
<g fill="${tint}" stroke="#0b1623" stroke-width="4">${points}</g></g>
<path d="M0 448H610" stroke="#acc4d4" stroke-width="2"/>
<text y="491" font-size="24" fill="${tint}">${closed ? "Stopped at the leaf" : "Crossed the threshold"}</text>
<text x="610" y="491" text-anchor="end" font-size="21">${String(moves)} ticks</text></g>`;
    })
    .join("\n");
  await writeFile(
    "tests/integration/settlement/unit-door-section.svg",
    `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="834" viewBox="0 0 1400 834" font-family="DejaVu Sans,sans-serif" fill="#edf5fb">
<title>Two static apartment door states, measured independently after cold restore</title>
<rect width="100%" height="100%" fill="#0b1623"/>
<pattern id="grid" patternUnits="userSpaceOnUse" width="40.5" height="40.5"><path d="M0 40.5V0H40.5" fill="none" stroke="#2d4d59"/></pattern>
<text x="56" y="51" font-size="19" fill="#72d7c9">SCENURGY  /  BUILDINGS + LEVELS</text>
<text x="1344" y="51" text-anchor="end" font-size="19" fill="#b2c7d6">CPU elevation  ·  retained near LOD</text>
<text x="54" y="112" font-size="44" font-weight="bold">One upper doorway, two static installations</text>
${panels}
<path stroke="#3f596d" d="M56 718H1344"/>
<text x="56" y="763" font-size="22">At all nine dots, Havok rays and optical picks agree from both sides.</text>
<text x="56" y="801" font-size="22" fill="#b2c7d6">Each walk starts at the street, climbs 18 steps, visits the furnished room and returns to the street.</text>
</svg>\n`,
  );
}
