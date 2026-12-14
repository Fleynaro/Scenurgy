import { rasterEdges } from "../../apps/client/rendering/site/raster-edges";
import { test, expect } from "@playwright/test";
import { buildSiteGeometry, solveSite } from "@scenurgy/settlement-pack";

type Point = readonly [number, number];
type Triangle = readonly [Point, Point, Point];
const side = 512;

/** @param seed - Survey seed. @param cellSize - Metres per station.
 * @param angle - Independent map rotation in radians.
 * @param stitched - Opt in only to the measured presentation subdivision.
 * @returns Just the real provider's opaque ground and wet polygons, in clip
 * coordinates. A top-down projection isolates raster coverage from depth,
 * vegetation, lighting, LOD, atmospheric shading and physical contacts. */
function terrain(seed: number, cellSize: number, angle: number, stitched: boolean) {
  const style = { period: 0.5, richness: 0.45, hue: 55 };
  const size = 15;
  const result = solveSite({
    seed,
    size,
    cellSize,
    style,
    links: [],
    samples: [],
    vegetation: 0.15,
    relief: 1.3,
    rivers: 1,
    lakes: 0,
    items: [
      {
        id: "stand",
        form: "lamp",
        width: 1,
        depth: 1,
        floors: 1,
        support: "land",
        entrance: false,
        style,
      },
    ],
  });
  if (result.kind !== "Witness") throw Error("Missing coverage witness");
  const triangles: Triangle[] = [];
  const c = (Math.cos(angle) * 1.8) / (size * cellSize),
    s = (Math.sin(angle) * 1.8) / (size * cellSize);
  for (const source of buildSiteGeometry(result.plan, "far").batches) {
    const b = stitched ? rasterEdges(source, result.plan) : source;
    if (b.material !== "earth" && b.material !== "water") continue;
    const point = (at: number): Point => {
      const i = 3 * Number(b.indices[at]);
      const x = Number(b.positions[i]),
        z = Number(b.positions[i + 2]);
      return [Math.fround(c * x - s * z), Math.fround(s * x + c * z)];
    };
    for (const part of b.parts) {
      if (
        part.owner !== null ||
        !["ground", "bank", "shallows", "water", "cascade"].includes(part.part)
      )
        continue;
      const end = 3 * (part.firstFace + part.faceCount);
      for (let i = 3 * part.firstFace; i < end; i += 3)
        triangles.push([point(i), point(i + 1), point(i + 2)]);
    }
  }
  return triangles;
}

/** @param p - Test sample in top-left pixel space. @param t - Directed source triangle.
 * @returns Coverage including top and left boundaries, excluding right/bottom.
 * The tie matters: a sample can sit exactly on one of two unequal edge cuts. */
function covers(p: Point, t: Triangle) {
  const inside = ([x, y]: Point, [u, v]: Point) => {
    const area = (u - x) * (p[1] - y) - (v - y) * (p[0] - x);
    return area < 0 || (area === 0 && (v > y || (v === y && u < x)));
  };
  return inside(t[0], t[1]) && inside(t[1], t[2]) && inside(t[2], t[0]);
}

/** @param faces - Clip-space mesh. @param divisions - Subpixel lattice or zero for continuous edges.
 * @returns A separate CPU projection, not a readback of any renderer-internal coverage bit. */
function raster(faces: readonly Triangle[], divisions: number): Triangle[] {
  const axis = (v: number) => {
    const x = (side * (1 + v)) / 2;
    return divisions ? Math.round(x * divisions) / divisions : x;
  };
  const map = (p: Point): Point => [axis(p[0]), axis(p[1])];
  return faces.map(([a, b, c]) => [map(a), map(b), map(c)]);
}

/** @param faces - Continuously projected triangles. @param p - Pixel centre.
 * @returns Whether that pixel meets an opposite pair of overlapping straight
 * edge intervals with different endpoints. This tests geometry independently
 * of any assumed rasterizer or grid subdivisions. */
function splitAt(faces: readonly Triangle[], p: Point): boolean {
  const near: [Point, Point][] = [];
  for (const [a, b, c] of faces)
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const dx = v[0] - u[0],
        dy = v[1] - u[1],
        length = Math.hypot(dx, dy);
      if (!length) continue;
      const along = ([x, y]: Point) => (dx * (x - u[0]) + dy * (y - u[1])) / length;
      const offset = ([x, y]: Point) => Math.abs(dx * (y - u[1]) - dy * (x - u[0])) / length;
      if (offset(p) > 1 || along(p) < -1 || along(p) > length + 1) continue;
      // One thousandth of a pixel allows the independent Float32 casts of
      // points on this line, but not a visible gap or a parallel nearby line.
      for (const [start, end] of near) {
        if (offset(start) > 0.001 || offset(end) > 0.001) continue;
        const lo = along(end),
          hi = along(start);
        if (
          Math.min(hi, length) - Math.max(lo, 0) > 0.001 &&
          (Math.abs(lo) > 0.001 || Math.abs(hi - length) > 0.001)
        )
          return true;
      }
      near.push([u, v]);
    }
  return false;
}

test("survey coverage distinguishes physical cuts from one-sample raster gaps", async ({
  page,
}, info) => {
  const records = [];
  const cases = (
    [
      [127, 2, 0.36],
      [617, 3.25, -0.29],
      [421, 1.5, 0.62],
    ] as const
  ).flatMap(([seed, pitch, angle]) =>
    [false, true].map((stitched) => ({ seed, pitch, angle, stitched })),
  );
  for (const { seed, pitch, angle, stitched } of cases) {
    const triangles = terrain(seed, pitch, angle, stitched);
    expect(triangles.length).toBeGreaterThan(100);
    const shot = await page.evaluate(
      ({ side, vertices }) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = side;
        const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
        if (!gl) throw Error("Coverage probe needs WebGL 2");
        const prog = gl.createProgram();
        const attach = (type: number, source: string) => {
          const shader = gl.createShader(type);
          if (!shader) throw Error("No shader");
          gl.shaderSource(shader, "#version 300 es\n" + source);
          gl.compileShader(shader);
          gl.attachShader(prog, shader);
          gl.deleteShader(shader);
        };
        attach(
          gl.VERTEX_SHADER,
          "layout(location=0) in vec2 p;void main(){gl_Position=vec4(p.x,-p.y,0.,1.);}",
        );
        attach(
          gl.FRAGMENT_SHADER,
          "precision highp float;out vec4 c; void main(){c=vec4(0.,0.,0.,1.);}",
        );
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS))
          throw Error(gl.getProgramInfoLog(prog) ?? "Invalid program");
        const positions = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, positions);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.useProgram(prog);
        gl.clearColor(1, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 2);
        const pixels = new Uint8Array(side * side * 4);
        gl.readPixels(0, 0, side, side, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        gl.deleteProgram(prog);
        gl.deleteBuffer(positions);
        // Keep a central square guaranteed inside every rotation of this survey.
        // Never call clear pixels beyond the physical boundary a crack.
        const hits = [];
        for (let y = 102; y < side - 102; y++)
          for (let x = 102; x < side - 102; x++) {
            const red = Number(pixels[4 * ((side - y - 1) * side + x)]);
            if (red) hits.push({ x, y, red });
            // A total draw failure must not turn into a quadratic CPU replay.
            if (hits.length > side * 2) throw Error("Extensive uncovered survey");
          }
        return {
          hits,
          samples: Number(gl.getParameter(gl.SAMPLES)),
          bits: Number(gl.getParameter(gl.SUBPIXEL_BITS)),
          error: gl.getError(),
        };
      },
      { side, vertices: triangles.flat(2) },
    );
    expect(shot.error).toBe(0);
    // Sample positions aren't portable. Report the 4x SwiftShader model
    // separately instead of requiring a particular device to expose cracks.
    const exact = raster(triangles, 0),
      rounded = raster(triangles, 16);
    const offsets = [
      [3, 7],
      [7, 5],
      [1, 3],
      [5, 1],
    ] as const;
    // Check a regular interior grid independent of any GPU result. Hardware
    // with finer quantisation (or no MSAA) may legitimately expose no holes.
    for (let y = 108; y < side - 108; y += 19)
      for (let x = 108; x < side - 108; x += 19)
        if (!exact.some((t) => covers([x + 0.5, y + 0.5], t)))
          throw Error("Missing interior surface");
    let reproduced = 0,
      junctions = 0;
    for (const { x, y, red } of shot.hits) {
      const misses = (faces: Triangle[]) =>
        offsets.filter(([u, v]) => !faces.some((t) => covers([x + u / 8, y + v / 8], t))).length;
      expect(misses(exact)).toBe(0);
      if (splitAt(exact, [x + 0.5, y + 0.5])) junctions++;
      if (Math.abs(red - (255 * misses(rounded)) / 4) < 1) reproduced++;
    }
    expect(junctions).toBe(shot.hits.length);
    if (stitched) expect(shot.hits).toHaveLength(0);
    records.push({
      seed,
      pitch,
      angle,
      stitched,
      triangles: triangles.length,
      exposed: shot.hits.length,
      reproduced,
      junctions,
      samples: shot.samples,
      bits: shot.bits,
    });
  }
  await info.attach("survey-coverage.json", {
    body: JSON.stringify(records),
    contentType: "application/json",
  });
});
