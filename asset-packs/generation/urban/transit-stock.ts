import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Lod, XYZ } from "../contracts";
import type { TramCourse } from "./types";
import { tramFrame } from "./transit";

type Frame = ReturnType<typeof tramFrame>;
type Range = NonNullable<GalleryMesh["surfaces"]>[number];
const slot = parseLocalId("tram", "street");

/** Flat-sided section batch. Tint is linear vertex pigment, not irradiance.
 * Each optical face remains addressable via its contiguous construction run. */
class Stock {
  private readonly xyz: number[] = [];
  private readonly rgba: number[] = [];
  private readonly index: number[] = [];
  private readonly normals: number[] = [];
  private readonly surfaces: Range[] = [];
  constructor(private readonly kind: "metal" | "concrete") {}

  /** @param part - Component identity local to a corridor.
   * @param colour - sRGB pigment, independent of spectator lighting.
   * @param a - Start cross-section. @param b - End cross-section.
   * @param offset - Right displacement. @param width - Full lateral span.
   * @param bottom - Lower section offset from the track datum.
   * @param top - Upper section offset. @param closed - Internal seams of
   * continuous rails have no transverse faces, discrete props do. */
  bar(
    part: string,
    colour: number,
    a: Frame,
    b: Frame,
    offset: number,
    width: number,
    bottom: number,
    top: number,
    closed = true,
  ) {
    const c = [16, 8, 0].map((shift) => (((colour >>> shift) & 255) / 255) ** 2.2);
    const firstIndex = this.index.length;
    const vertex = (f: Frame, side: number, h: number): XYZ => {
      const x = offset + (side * width) / 2;
      return { x: f.x + x * f.rx, y: f.y + h, z: f.z + x * f.rz };
    };
    const face = (u: XYZ, v: XYZ, w: XYZ, t: XYZ) => {
      const ax = v.x - u.x,
        ay = v.y - u.y,
        az = v.z - u.z;
      const bx = t.x - u.x,
        by = t.y - u.y,
        bz = t.z - u.z;
      const nx = ay * bz - az * by,
        ny = az * bx - ax * bz,
        nz = ax * by - ay * bx;
      const n = Math.hypot(nx, ny, nz);
      if (n < 1e-10) return;
      const i = this.xyz.length / 3;
      for (const q of [u, v, w, t]) {
        this.xyz.push(q.x, q.y, q.z);
        this.normals.push(nx / n, ny / n, nz / n);
        this.rgba.push(...c, 1);
      }
      this.index.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    const al = vertex(a, -1, top),
      ar = vertex(a, 1, top),
      bl = vertex(b, -1, top),
      br = vertex(b, 1, top);
    const ll = vertex(a, -1, bottom),
      lr = vertex(a, 1, bottom),
      rl = vertex(b, -1, bottom),
      rr = vertex(b, 1, bottom);
    face(al, bl, br, ar);
    face(rl, ll, lr, rr);
    face(ll, rl, bl, al);
    face(rr, lr, ar, br);
    if (closed) {
      face(ll, al, ar, lr);
      face(rl, rr, br, bl);
    }
    this.surfaces.push({ part, slot, firstIndex, indexCount: this.index.length - firstIndex });
  }

  /** @returns One indexed draw per distinct substrate or none when absent. */
  finish(): GalleryMesh[] {
    if (!this.index.length) return [];
    if (this.xyz.length > 65535 * 3)
      throw RangeError("Too much streetcar stock inside one occurrence");
    const metal = this.kind === "metal";
    return [
      {
        part: "tram." + this.kind,
        stock: this.kind,
        material: "tram-" + this.kind,
        color: [1, 1, 1],
        metallic: metal ? 0.58 : 0.02,
        roughness: metal ? 0.38 : 0.79,
        positions: new Float32Array(this.xyz),
        indices: new Uint16Array(this.index),
        colors: new Float32Array(this.rgba),
        normals: new Float32Array(this.normals),
        surfaces: this.surfaces,
      },
    ];
  }
}

/** @param frame - Datum and tangent at the centre of a fitting.
 * @param depth - Length of the fitting along the alignment, in metres.
 * @returns Parallel cuts, so hardware at a gradient remains vertical. */
function cuts(frame: Frame, depth: number) {
  const at = (s: number) => ({ ...frame, x: frame.x - frame.rz * s, z: frame.z + frame.rx * s });
  return [at(-depth / 2), at(depth / 2)] as const;
}

/** @param courses - Physical service spans on this street, including real
 * corner tangents. @param lod - Representation only. @param detail - Local
 * furnishing density; rail heads and civil supports never change with detail.
 * @returns Independent concrete and steel batches, maximum installed height,
 * platform and pier counts. This is infrastructure, not moving vehicles. */
export function projectTram(courses: readonly TramCourse[], lod: Lod, detail: number) {
  const steel = new Stock("metal"),
    stone = new Stock("concrete");
  let rise = 0,
    stops = 0,
    piers = 0,
    turnbacks = 0;
  const fine = lod === 0 && detail > 0.35;
  for (const [k, track] of courses.entries()) {
    const name = "tram." + String(k) + ".";
    const length = Math.hypot(track.a.x - track.b.x, track.a.z - track.b.z);
    const frame = (t: number) => tramFrame(track, t);
    const spans = track.bend ? 8 : track.height ? Math.ceil(length / 5) : 1;
    const raised = track.height > 0;
    for (let i = 0; i < spans; i++) {
      const a = frame(i / spans),
        b = frame((i + 1) / spans);
      const part = name + "bay." + String(i) + ".";
      rise = Math.max(rise, a.y, b.y);
      if (raised) {
        // A continuous 6.7 m deck fits between the two outside traffic
        // lanes, even on the minimum 18 m avenue. A deep central spine
        // carries both tracks; the narrower bearing cap sits at each pier.
        stone.bar(part + "deck", 0xa9a69e, a, b, 0, 6.7, -0.38, 0.014, false);
        stone.bar(part + "girder", 0x777c7f, a, b, 0, 4.9, -0.78, -0.37, false);
        if (lod < 2) stone.bar(part + "trackbed", 0x777572, a, b, 0, 6, 0.015, 0.04, false);
      }
      for (const dir of [-1, 1]) {
        const line = part + (dir === 1 ? "out." : "in.");
        const lane = dir * 1.54;
        if (raised) {
          stone.bar(line + "parapet", 0xd3d1c5, a, b, 3.24 * dir, 0.22, 0, 0.45, false);
          if (lod < 2) steel.bar(line + "top", 0x656b70, a, b, 3.24 * dir, 0.13, 0.45, 0.54, false);
        } else if (lod < 2 && !track.reserved)
          stone.bar(line + "slab", 0x706f6c, a, b, lane, 2.72, 0.003, 0.011, false);
        for (const side of [-1, 1]) {
          const trackId = line + (side === 1 ? "right." : "left.");
          const x = lane + side * 0.7175;
          const rail = raised ? 0.13 : 0.033;
          // On embedded track the dark elastomer groove and the polished
          // head remain distinct. Leave the carriageway flat, not ballasted.
          if (lod < 2)
            steel.bar(
              trackId + "groove",
              0x25272b,
              a,
              b,
              x,
              0.21,
              raised ? 0.04 : 0.012,
              rail - 0.006,
              false,
            );
          steel.bar(
            trackId + "head",
            0xd4d6d5,
            a,
            b,
            x,
            lod === 2 ? 0.12 : 0.078,
            rail - 0.016,
            rail,
            false,
          );
        }
        if (lod < 2) {
          // A low contact wire through the crossing clears the upper
          // deck's soffit. There's no upright in the central road box.
          steel.bar(line + "wire", 0x342e2a, a, b, lane, 0.035, 5.08, 5.115, false);
          if (fine) steel.bar(line + "messenger", 0x43403b, a, b, lane, 0.027, 5.41, 5.437, false);
        }
      }
    }
    if (track.hub) continue;
    // Turnback at a *real* service end, never at the edge of a streamed
    // interval. Bidirectional streetcars reverse across a trailing switch;
    // no giant bumper is placed in a lane shared with road traffic.
    for (const entry of [true, false]) {
      if (!(entry ? track.terminalA : track.terminalB)) continue;
      const terminal = name + (entry ? "origin." : "terminus.");
      const station = (d: number) => frame(entry ? d / length : 1 - d / length);
      const run = Math.min(19.5, length * (track.terminalA && track.terminalB ? 0.48 : 0.96));
      const inset = Math.min(2.4, run * 0.14);
      const rail = raised ? 0.13 : 0.033;
      for (const dir of [-1, 1]) {
        const x = dir * 1.54,
          key = terminal + String(dir) + ".";
        if (track.garage) continue;
        steel.bar(
          key + "end",
          0x343b42,
          ...cuts(station(0.17), 0.23),
          x,
          1.74,
          rail - 0.01,
          rail + 0.012,
        );
        if (lod < 2) {
          const post = cuts(station(Math.min(1, 0.2 * length)), 0.1),
            lateral = raised ? 3.24 : track.width / 2 - 1.52;
          steel.bar(
            key + "pole",
            0x525b61,
            ...post,
            dir * lateral,
            0.1,
            raised ? 0.42 : 0.14,
            3.18,
          );
          steel.bar(key + "board", 0x313842, ...post, dir * lateral, 0.49, 2.38, 3.06);
          for (const mark of [-1, 1])
            steel.bar(
              key + "bar." + String(mark),
              0xffb02d,
              ...cuts(station(Math.min(1, 0.2 * length)), 0.11),
              dir * lateral,
              0.39,
              2.64 + 0.12 * mark,
              2.74 + 0.12 * mark,
            );
        }
      }
      if (run < 10) continue;
      // Ease the bypass laterally and meet the two running pairs at
      // matching tangents, independent of near/detail simplification.
      const step = (t: number) => {
        const f = station(inset + (run - inset) * t);
        const x = (entry ? 1 : -1) * 1.54 * (1 - 2 * t * t * (3 - 2 * t));
        return { ...f, x: f.x + x * f.rx, z: f.z + x * f.rz };
      };
      for (let k = 0; k < 8; k++) {
        const a = step(entry ? k / 8 : (k + 1) / 8),
          b = step(entry ? (k + 1) / 8 : k / 8);
        for (const dir of [-1, 1]) {
          const key = terminal + "switch." + String(k) + "." + String(dir);
          if (lod < 2)
            steel.bar(
              key + ".check",
              0x25272b,
              a,
              b,
              dir * 0.7175,
              0.165,
              rail - 0.014,
              rail + 0.001,
              false,
            );
          steel.bar(
            key + ".running",
            0xcdd1cf,
            a,
            b,
            dir * 0.7175,
            lod === 2 ? 0.12 : 0.078,
            rail - 0.008,
            rail + 0.004,
            false,
          );
        }
      }
      turnbacks++;
    }
    // A curb or bollard on the first few horizontal metres would poke up
    // through the trackbed. Both end ramps have symmetric cubic easing;
    // after one third of the climb even the lowest allowed deck clears it.
    const safe = 20 + (20 * track.height) / 3;
    const left = Math.max(0.5, safe - track.start);
    const right = Math.max(0.5, safe - (track.length - track.end));
    if (raised && length - left - right > 2.5) {
      // Never let the road divider run through a row of unprotected
      // columns. Keep the median out of the adjacent junction trim.
      const a = { ...frame(left / length), y: 0 },
        b = { ...frame(1 - right / length), y: 0 };
      stone.bar(name + "median", 0xb7afa1, a, b, 0, 2.14, 0, 0.17);
      if (lod < 2)
        for (const dir of [-1, 1]) {
          stone.bar(name + "edge." + String(dir), 0xdad9d3, a, b, dir * 1.01, 0.12, 0.17, 0.235);
          if (fine)
            for (const end of [a, b]) {
              const direction = end === a ? "start." : "end.";
              if (frame(end === a ? left / length : 1 - right / length).y < 1.85) continue;
              const side = name + "reflector." + direction + String(dir);
              steel.bar(side + ".base", 0x363e43, ...cuts(end, 0.16), dir * 0.77, 0.16, 0.17, 0.94);
              steel.bar(side + ".band", 0xffca56, ...cuts(end, 0.17), dir * 0.77, 0.17, 0.68, 0.88);
            }
        }
    }
    if (track.reserved) {
      const a = frame(0),
        b = frame(1);
      // Walkway lip and a cable guide leave clearance beyond the
      // effective car envelope and keep the service path clear of street traffic.
      for (const dir of [-1, 1]) {
        const key = name + (dir < 0 ? "left." : "right.");
        stone.bar(key + "duct", 0x88847c, a, b, dir * 3.65, 0.7, 0, 0.22, false);
        if (lod < 2) {
          stone.bar(key + "warning", 0xeac05a, a, b, dir * 3.43, 0.095, 0.22, 0.232, false);
          steel.bar(key + "cableTray", 0x40474c, a, b, dir * 3.81, 0.18, 0.22, 0.245, false);
        }
      }
    }
    if ((fine && raised) || (track.reserved && lod < 2)) {
      // Fix tie phase to the entire route rather than restarting at each page.
      for (
        let s = 0.39 + Math.ceil((track.start - 0.39) / 0.78) * 0.78 - track.start;
        s < length;
        s += 0.78
      ) {
        if (track.reserved && (s < 0.115 || s > length - 0.115)) continue;
        const cut = cuts(frame(s / length), 0.23);
        for (const dir of [-1, 1])
          stone.bar(
            name + "sleeper." + String(dir) + "." + String(Math.floor(s * 10)),
            0x58514b,
            ...cut,
            dir * 1.54,
            2.38,
            track.reserved ? 0 : 0.04,
            track.reserved ? 0.015 : 0.075,
          );
      }
    }
    // Place piers and gantries within their own clipped straight interval.
    // Exact endpoint stations never get duplicated by a different owner.
    const bays = Math.ceil(length / 28);
    for (let j = 0; j < bays; j++) {
      const f = frame((j + 0.5) / bays),
        part = name + "support." + String(j) + ".";
      if (raised && f.y > 0.9) {
        stone.bar(part + "shaft", 0xb3afa1, ...cuts(f, 1.12), 0, 1.28, -f.y, -0.76);
        if (f.y > 1.5) {
          stone.bar(part + "cap", 0xa4a59d, ...cuts(f, 1.46), 0, 4.45, -1.17, -0.76);
          stone.bar(part + "curb", 0xd7d4ca, ...cuts(f, 2.1), 0, 1.7, -f.y, -f.y + 0.28);
          if (lod < 2 && f.y > 2.4) {
            stone.bar(part + "corbel", 0x90928f, ...cuts(f, 1.33), 0, 2.8, -1.44, -1.17);
            stone.bar(part + "shoulder", 0x959691, ...cuts(f, 1.26), 0, 1.88, -1.65, -1.44);
            if (fine)
              for (const dir of [-1, 1]) {
                steel.bar(
                  part + "warning." + String(dir),
                  0xd29e3c,
                  ...cuts(f, 1.16),
                  dir * 0.625,
                  0.055,
                  -f.y + 0.87,
                  -f.y + 1.12,
                );
              }
          }
        }
        piers++;
      }
      if (lod === 2 || length < 3.5) continue;
      const x = raised ? 3.24 : track.width / 2 - 1.67;
      const footing = raised ? 0.45 : 0.15;
      for (const dir of [-1, 1]) {
        const leg = part + (dir === 1 ? "right." : "left.");
        steel.bar(leg + "mast", 0x525b61, ...cuts(f, 0.16), dir * x, 0.16, footing, 5.81);
        steel.bar(
          leg + "socket",
          0x383d41,
          ...cuts(f, 0.27),
          dir * x,
          0.27,
          footing,
          footing + 0.42,
        );
        steel.bar(leg + "insulator", 0x4e4f49, ...cuts(f, 0.09), dir * 1.54, 0.09, 5.09, 5.63);
        if (fine) {
          steel.bar(leg + "cap", 0x92979a, ...cuts(f, 0.24), dir * x, 0.24, 5.81, 5.88);
          steel.bar(
            leg + "stripe",
            0xd7b248,
            ...cuts(f, 0.18),
            dir * x,
            0.18,
            footing + 0.42,
            footing + 0.57,
          );
        }
      }
      steel.bar(part + "span", 0x50575c, ...cuts(f, 0.1), 0, 2 * x + 0.15, 5.6, 5.71);
    }
    const bay = Math.floor((track.start + track.end) / 2 / 108);
    if (track.reserved || raised || lod === 2 || length < 30 || bay % 3 !== 0 || detail < 0.2)
      continue;
    for (const dir of [-1, 1]) {
      const id = name + (dir === 1 ? "outbound." : "inbound.");
      const center = frame(0.5 + dir * 0.19),
        x = dir * (track.width / 2 - 2);
      const at = (d: number) => ({
        ...center,
        x: center.x - center.rz * d,
        z: center.z + center.rx * d,
      });
      const side = dir * 3.03;
      const mid = (x + side) / 2;
      // Curb extensions end just outside the loading envelope. Ordinary
      // two-lane streets use a tactile strip on the existing footway.
      const room = Math.abs(x) - 3.03;
      if (room > 0.04) stone.bar(id + "island", 0xc4bfb4, ...cuts(center, 11), mid, room, 0, 0.15);
      stone.bar(
        id + "tactile",
        0xf3c450,
        ...cuts(center, 10.8),
        side + dir * 0.19,
        0.36,
        0.15,
        0.171,
      );
      const post = cuts(at(dir * 4.9), 0.085);
      steel.bar(id + "pole", 0x5c6568, ...post, side + dir * 0.54, 0.085, 0.15, 3.18);
      steel.bar(id + "flag", 0xab3932, ...post, side + dir * 0.54, 0.54, 2.46, 3.15);
      if (room > 1.7 && detail >= 0.5) {
        // A shelter stays within the curb extension; narrower corridors
        // keep the accessible tactile band and a boarding flag only.
        const canopy = side + dir * 1.11;
        const back = side + dir * 1.68;
        const key = id + "shelter.";
        steel.bar(key + "roof", 0x4d6269, ...cuts(center, 4.55), canopy, 1.43, 2.49, 2.58);
        steel.bar(
          key + "fascia",
          0xc44235,
          ...cuts(center, 4.59),
          side + dir * 0.405,
          0.075,
          2.43,
          2.59,
        );
        steel.bar(key + "lintel", 0x45515b, ...cuts(center, 4.42), back, 0.15, 2.24, 2.49);
        for (const end of [-1, 1]) {
          const column = key + "upright." + String(end);
          steel.bar(column, 0x364755, ...cuts(at(end * 2.03), 0.105), back, 0.115, 0.15, 2.44);
          steel.bar(
            column + ".shoe",
            0x383f44,
            ...cuts(at(end * 2.03), 0.18),
            back,
            0.18,
            0.15,
            0.32,
          );
        }
        if (fine) {
          // Slatted windbreak, route panel and backless seat. The open
          // shelter sides preserve through movement on the island.
          const sign = at(1.36);
          steel.bar(key + "panel", 0x465b63, ...cuts(sign, 1.34), back, 0.082, 0.16, 2.31);
          steel.bar(
            key + "timetable",
            0xe4e5d9,
            ...cuts(sign, 1.13),
            back - dir * 0.055,
            0.038,
            0.86,
            2.08,
          );
          for (let i = 0; i < 4; i++) {
            const panel = key + "code." + String(i);
            steel.bar(
              panel,
              [0xbe3b36, 0x217590, 0x537655, 0x484e55][i] ?? 0x45474c,
              ...cuts(sign, 0.92),
              back - dir * 0.08,
              0.014,
              1.87 - i * 0.23,
              1.94 - i * 0.23,
            );
          }
          for (let i = 0; i < 9; i++)
            stone.bar(
              key + "slat." + String(i),
              i % 2 ? 0x875439 : 0x945f43,
              ...cuts(at(-0.69), 2.67),
              back,
              0.063,
              0.48 + i * 0.18,
              0.607 + i * 0.18,
            );
          for (const end of [-1, 1])
            steel.bar(
              key + "pedestal." + String(end),
              0x40454b,
              ...cuts(at(-0.69 + end * 0.86), 0.12),
              canopy + dir * 0.18,
              0.37,
              0.15,
              0.59,
            );
          for (let i = 0; i < 4; i++)
            stone.bar(
              key + "seat." + String(i),
              0xbb8250,
              ...cuts(at(-0.69), 2.43),
              canopy + dir * i * 0.115,
              0.108,
              0.59,
              0.654,
            );
        }
      }
      if (lod === 0) {
        steel.bar(
          id + "route",
          0xeeeeea,
          ...cuts(at(dir * 4.9), 0.095),
          side + dir * 0.54,
          0.43,
          2.61,
          2.92,
        );
        for (let j = 0; j < 22; j++)
          stone.bar(
            id + "rib." + String(j),
            0xd49d3e,
            ...cuts(at(-5.15 + j * 0.49), 0.027),
            side + dir * 0.19,
            0.365,
            0.171,
            0.18,
          );
      }
      stops++;
    }
  }
  return { rise, stops, piers, turnbacks, meshes: [...stone.finish(), ...steel.finish()] };
}
