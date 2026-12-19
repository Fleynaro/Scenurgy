import { describe, expect, it } from "vitest";
import { driveIndication } from "../../apps/client/games/space/instruments/panel-drive";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import {
  panelDraws,
  panelOwner,
  panelUV,
} from "../../apps/client/games/space/instruments/panel-geometry";
import {
  hullIcon,
  impactUV,
  scopeResolution,
} from "../../apps/client/games/space/instruments/panel-silhouette";
import { scopeIdent, scopePoint } from "../../apps/client/games/space/instruments/panel-art";
const slot = parseLocalId("surface", "/test"),
  quad: GalleryMesh = {
    part: "batch",
    material: "steel",
    color: [0.2, 0.3, 0.4],
    indices: new Uint16Array([0, 1, 2, 2, 3, 0]),
    positions: new Float32Array([-1, 1, 0, 1, 1, 0, 1, -1, 0, -1, -1, 0]),
  };
describe("cockpit face binding", () => {
  it("binds only the exact live namespace, not similar engravings or arbitrary emissive paint", () => {
    expect(panelOwner("tie.bus.live.screen.target")).toBe("screen.target");
    expect(panelOwner("pilot.live.stick.grip")).toBe("stick");
    expect(panelOwner("alive.screen.target")).toBeUndefined();
    expect(panelOwner("live.lamp.threatened")).toBeUndefined();
    expect(panelOwner("live.screen.unsupported")).toBeUndefined();
  });
  it("isolates live glass from its fixed bezel even when the source has one material and one mesh", () => {
    const mesh = {
      ...quad,
      surfaces: [
        { part: "bezel", slot, firstIndex: 0, indexCount: 3 },
        { part: "cut-id", sourcePart: "a.live.screen.radar", slot, firstIndex: 3, indexCount: 3 },
      ],
    };
    const draws = panelDraws(mesh);
    expect(draws.map((x) => x.binding)).toEqual([undefined, "screen.radar"]);
    expect(draws.map((x) => x.mesh.indices.length)).toEqual([3, 3]);
    expect(draws[1]?.mesh.surfaces?.[0]?.sourcePart).toBe("a.live.screen.radar");
  });
  it("faces pilot with +Y at top, and preserves side screen projection on inclined glass", () => {
    expect([...panelUV(quad, [0, 0, -2])!]).toEqual([1, 1, 0, 1, 0, 0, 1, 0]);
    const sloped = {
      ...quad,
      positions: Float32Array.from(quad.positions, (v, i) =>
        i % 3 === 2 ? v + 0.33 * (quad.positions[i - 1] ?? 0) : v,
      ),
    };
    expect([...panelUV(sloped, [0, 0, -2])!].map((x) => Math.round(x))).toEqual([
      1, 1, 0, 1, 0, 0, 1, 0,
    ]);
  });
  it("leaves a separated pair of wings visibly split and excludes non-solid effects", () => {
    const vertical = (x: number): GalleryMesh => ({
      ...quad,
      positions: new Float32Array([x - 0.2, 0, -1, x + 0.2, 0, -1, x + 0.2, 0, 1, x - 0.2, 0, 1]),
    });
    const result = hullIcon(
      [vertical(-0.7), vertical(0.7), { ...vertical(0), nonSolid: true }],
      [0, 0, 0],
      [1, 0.1, 1],
    );
    const row = 24 * scopeResolution;
    expect(result.pixels[row + 8]).toBe(1);
    expect(result.pixels[row + 39]).toBe(1);
    expect(result.pixels[row + 24]).toBe(0);
  });
  it("places an off-centre hit on the projected hull rather than on the display box", () => {
    const narrow = hullIcon([], [1, 2, 3], [2, 1, 10]);
    const [u, v] = impactUV(narrow, { x: 1, z: -1 });
    expect(u).toBeCloseTo(0.40625);
    expect(v).toBeCloseTo(0.96875);
    expect(impactUV(narrow, { x: 0, z: 0 })).toEqual([0.5, 0.5]);
  });
  it("does not describe six nozzles as six engines, and flags a partially running core", () => {
    const nozzles = { online: 5, total: 6 };
    expect(driveIndication(nozzles)).toEqual({ label: "NOZZLES  5 / 6", warning: true, units: [] });
    const states = [
      { id: "port", state: "running" },
      { id: "starboard", state: "partial" },
    ] as const;
    expect(driveIndication(nozzles, { online: 2, total: 2, units: states })).toEqual({
      label: "ENGINES  2 / 2",
      warning: true,
      units: states,
    });
    expect(driveIndication({ online: 0, total: 0 }).label).toBe("NOZZLES  N/A");
  });
  it("shows a pursuing craft on the scope even when another ship is inspected ahead", () => {
    expect(scopeIdent("tie-bomber", "tie-interceptor")).toBe("tie-interceptor");
    expect(scopeIdent("tie-bomber", undefined)).toBe("tie-bomber");
    expect(scopeIdent(undefined, undefined)).toBeUndefined();
  });
  it("nose and tail are not conflated, independent of distance", () => {
    expect(scopePoint({ x: 0, y: 0, z: 100 })).toEqual([128, 133]);
    expect(scopePoint({ x: 0, y: 0, z: -100 })).toEqual([128, 229]);
    expect(scopePoint({ x: 100, y: 0, z: 0 })).toEqual([80, 133]);
    expect(scopePoint({ x: 0, y: 100, z: 0 })).toEqual([128, 85]);
  });
});
