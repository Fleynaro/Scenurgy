import { describe, expect, it } from "vitest";
import { buildCargoDressing, buildDressedLevel, measuredAdditionalCargo } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/dressing";
import { lowerRouteAtlas } from "./mb2-sdestroyer-route-audit";
import { ladderModule, ladderPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/ladders";
import { budgetLevelPracticals, factoryLightModule, factoryLightPoint, factoryPractical } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/factory-lights";
import { ownsUprightWall, uprightFacadeOwners } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/supports";
import { westSillModule, westSillPoint, westSillStations } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/west-sill";
import { upperPerimeterJoins, upperPerimeterModule, upperPerimeterPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/upper-perimeter";
import { ownsRecessWall, recessModule, recessPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/recess";
import { highSoffitModule, highSoffitPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/high-soffit";
import { serviceCornerModule, serviceCornerPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/service-corner";
import { boundServiceGrate, serviceGratePoint, serviceGratePreview } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/service-grate";
import { dockRevealJoins, dockRevealModule, dockRevealPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/dock-reveal";
import { hangarShoulderJoins, hangarShoulderModule, hangarShoulderPoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/hangar-shoulder";
import { hangarStripModule } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/hangar-strip";
import { aftHangarFixtureJoins, aftHangarFixtureModule } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/hangar-aft-fixture";
import { splayedWallModule } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/splayed-wall";
import { wallSconceModule, wallSconcePoint } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/wall-sconce";
import { consoleFrame } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/east-console";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { decks as surveyedStationRows } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/survey";
import { surveyOrigin } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";
import {
  levelSymbols,
  structuralContract,
} from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/semantic";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import { GallerySurfaceMapBudget } from "@scenurgy/asset-sdk";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";
import {
  alternateLayout,
  buildStructure,
  surveyedLayout,
  sockets,
  metresPerUnit,
  recoverSurveyProfile,
} from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";
import {
  conduitNormal,
  elbows,
} from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/systems";
import {
  Structure,
  wallModule,
  type Profile,
} from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/modules";
import type { Layout } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/layout";

const close = (a: number, b: number) => Math.abs(a - b) < 1e-5;
function hasDeck(l: Layout, x: number, z: number, y: number) {
  return l.floors.some((f) => {
    if (!close(f.y, y)) return false;
    const [a, b, c, d, e, g] = f.p;
    if (x < a - 1e-6 || x > b + 1e-6) return false;
    const t = (x - a) / (b - a);
    return z >= c + (e - c) * t - 1e-6 && z <= d + (g - d) * t + 1e-6;
  });
}

describe("private SDestroyer modular structural survey", () => {
  it("dresses the full map with all seventeen source cargo placements without spending the shell LOD budget", () => {
    const plan=surveyedLayout(), extra=measuredAdditionalCargo();
    expect(extra).toHaveLength(14);
    expect(extra.filter(p=>Math.abs(p.width-1.2)<1e-8)).toHaveLength(3);
    const originalIds=new Set([...(plan.cargo??[]),...extra].map(p=>p.id));
    expect(originalIds.size).toBe(17);
    const contact=buildCargoDressing(0,extra).contact;
    for(const tier of [0,1,2] as const) {
      const bare=buildStructure(plan,tier), scene=buildDressedLevel(tier,plan,extra);
      const placed = new Set(scene.meshes.flatMap(m=>(m.surfaces??[]).map(r=>r.part.split(".").slice(0,3).join("."))));
      expect([...originalIds].every(id=>placed.has(id))).toBe(true);
      expect(scene.ports).toEqual(bare.ports);
      expect(scene.shellTriangles).toBe(bare.tri);
      expect(scene.tri).toBe(bare.tri+scene.dressingTriangles);
      expect(Buffer.from(scene.contact.buffer,0,bare.contact.byteLength)
        .equals(Buffer.from(bare.contact.buffer))).toBe(true);
      expect(Buffer.from(scene.contact.buffer,bare.contact.byteLength).equals(Buffer.from(contact.buffer))).toBe(true);
      if(tier===2) expect(scene.dressingTriangles).toBe(168);
    }
    expect(()=>buildDressedLevel(2,plan,[plan.cargo![0]!])).toThrow(/fixed cargo body/);
  });

  it("maps fixed lower-deck clearance from the native construction", () => {
    const route = lowerRouteAtlas();
    expect(route.mouths).toHaveLength(26);
    expect(route.supportedCells).toBeGreaterThan(20_000);
    expect(route.mouths.every(m=>m.comp!==null)).toBe(true);
    expect(new Set(route.mouths.map(m=>m.comp)).size).toBe(1);
    const l=surveyedLayout();
    const stock=l.floors.find(f=>f.id==="structure.gate.d0175.threshold")!;
    expect(stock.p[2]).toBeCloseTo((-4136-surveyOrigin[2])*metresPerUnit,9);
    expect(stock.p[3]).toBeCloseTo((-4100-surveyOrigin[2])*metresPerUnit,9);
  });

  it("installs both source observation bays without changing the lower map", async () => {
    const plan=surveyedLayout();
    const [central,aft]=plan.observationBays!;
    expect(plan.observationBays).toHaveLength(2);
    expect(central!.replaces).toHaveLength(4);
    expect(aft!.replaces).toBeUndefined();
    const bare={...plan,observationBays:[]};
    const original=[ [3072,3456,832,-576,-448], [2528,2912,944,2912,3008] ];
    const apertures=[ [3072,3456,856,992,-448], [2592,2848,944,1104,2912] ];
    const toSource=(v: number,axis: number)=>Math.round(v/metresPerUnit+surveyOrigin[axis]!);
    const getGroup=(b: ReturnType<typeof buildStructure>,id: string) => b.meshes.flatMap(m=>
      (m.surfaces??[]).filter(s=>s.part===id).flatMap(s=>
        Array.from(m.indices.subarray(s.firstIndex,s.firstIndex+s.indexCount),index=>[
          toSource(m.positions[index*3]!,0),toSource(m.positions[index*3+1]!,1),toSource(m.positions[index*3+2]!,2),
        ])));
    const bounds=(sites: number[][], axis: number) => [
      Math.min(...sites.map(v=>v[axis]!)), Math.max(...sites.map(v=>v[axis]!)),
    ];
    const lower=(data: ReturnType<typeof buildStructure>) => {
      const out: number[]=[];
      for(let i=0;i<data.contact.length;i+=9) {
        const a=data.contact[i+1]!,b=data.contact[i+4]!,c=data.contact[i+7]!;
        if(Math.min(a,b,c)<8) for(let j=0;j<9;j++) out.push(data.contact[i+j]!);
      }
      return Buffer.from(Float32Array.from(out).buffer);
    };
    for(const tier of [0,1,2] as const) {
      const before=buildStructure(bare,tier), after=buildStructure(plan,tier);
      expect(after.ports).toEqual(before.ports);
      expect(after.ports).toHaveLength(26);
      expect(after.mechanisms).toEqual(before.mechanisms);
      expect(lower(after).equals(lower(before))).toBe(true);
      if(tier===2) expect(after.tri).toBeLessThan(15000);
      for(const [i,bay] of plan.observationBays!.entries()) {
        const floor=getGroup(after,bay.id+".floor"), pane=getGroup(after,bay.id+".pane");
        const [x0,x1,y,z0,z1]=original[i]!;
        const [px0,px1,py0,py1,pz]=apertures[i]!;
        expect(floor).toHaveLength(6);
        expect([bounds(floor,0), bounds(floor,1),bounds(floor,2)]).toEqual([[x0,x1],[y,y],[z0,z1]]);
        expect(pane).toHaveLength(12);
        expect([bounds(pane,0),bounds(pane,1),bounds(pane,2)]).toEqual([[px0,px1],[py0,py1],[pz,pz]]);
        const lo=px0!, hi=px1!, base=py0!, top=py1!;
        let physicalPane=0;
        for(let k=0;k<after.contact.length;k+=9) {
          const points=[0,3,6].map(j=>[0,1,2].map(d=>toSource(after.contact[k+j+d]!,d)));
          if (points.every(([x,y,z])=>z===pz && x!>=lo && x!<=hi && y!>=base && y!<=top)
             && bounds(points,0)[0]===lo && bounds(points,0)[1]===hi
             && bounds(points,1)[0]===base && bounds(points,1)[1]===top) physicalPane++;
        }
        expect(physicalPane).toBe(2);
      }
      for(const id of central!.replaces!) {
        expect(getGroup(before,id).length).toBeGreaterThan(0);
        expect(getGroup(after,id)).toEqual([]);
      }
      if(tier===2) {
        const signed=await structuralContract(plan,after.meshes,after.contact,after.ports,tier);
        const panes=signed.construction.slots.filter(s=>s.appearance==="star-wars:mb2-structure-observation-glass");
        expect(panes).toHaveLength(2);
        expect(panes.every(s=>s.optical.kind==="transmissive" && s.optical.transmittance===0.78)).toBe(true);
      }
    }
  });

  it("canonicalizes only a survey-rounding inversion, rejecting crossed module edges", () => {
    const station = [13.2, 13.804547125, 0, 2.5, 1.1727273125, 1.1727272875] as const;
    const p = recoverSurveyProfile(station);
    expect(p[4]).toBe(p[5]);
    expect((p[4] + p[5]) / 2).toBeCloseTo((station[4] + station[5]) / 2, 12);
    expect(() => recoverSurveyProfile([0, 2, 0, 2, 2.1, 2])).toThrow(/edges cross/);
    expect(() =>
      wallModule(
        new Structure(),
        "cross",
        station,
        { axis: 0, at: 0, sign: 1 },
        "bulkhead",
        0.12,
        0,
      ),
    ).toThrow(/Invalid bulkhead module/);
  });
  it("keeps the source datum, gate bearings and original upper deck altitude", () => {
    const l = surveyedLayout();
    expect(l.gates).toHaveLength(13);
    expect(l.gates.filter((g) => close(g.width, 4.8))).toHaveLength(2);
    expect(l.gates.filter((g) => close(g.width, 2.4))).toHaveLength(11);
    const a = l.gates[0]!;
    expect(a.at).toEqual([(3264 - 3552) * metresPerUnit, 0, (-608 + 2008) * metresPerUnit]);
    expect(a.axis).toBe(2);
    const b = l.gates.find((g) => g.id.endsWith("d0159"))!;
    expect(b.at).toEqual([(4660 - 3552) * metresPerUnit, 0, (-2712 + 2008) * metresPerUnit]);
    expect(b.axis).toBe(0);
    expect(l.floors.filter((d) => close(d.y, 3.2)).length).toBeGreaterThan(2);
  });
  it("places five two-pitch ramps with exact metre ties and no overlap at the station", () => {
    const l = surveyedLayout();
    expect(l.ramps).toHaveLength(10);
    for (let i = 0; i < 5; i++) {
      const a = l.ramps[2 * i]!,
        b = l.ramps[2 * i + 1]!;
      expect(
        close(a.at[0], b.at[0]) &&
          close(a.at[1] + a.rise, b.at[1]) &&
          close(a.at[2] - a.run, b.at[2]),
      ).toBe(true);
      expect(close(a.width, 2.4) && close(b.width, 2.4)).toBe(true);
      expect(b.at[1] + b.rise).toBeCloseTo(3.1, 10);
    }
  });
  it("places real floor on both sides of every gate, including source steps", () => {
    const l = surveyedLayout();
    for (const g of l.gates)
      for (const span of [-0.3, 0, 0.3]) {
        const [x, y, z] = g.at,
          dx = g.axis === 0 ? span : 0,
          dz = g.axis === 2 ? span : 0;
        expect(
          hasDeck(l, x + dx, z + dz, y) || hasDeck(l, x + dx, z + dz, y + metresPerUnit * 4),
          g.id,
        ).toBe(true);
      }
  });
  it("delegates each coincident jamb and lintel surface to one owner", () => {
    const l = surveyedLayout();
    const occupies = (p: readonly number[], u: number, y: number) => {
      const [a, b, lo0, hi0, lo1, hi1] = p as readonly [
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      if (u <= a + 1e-6 || u >= b - 1e-6) return false;
      const f = (u - a) / (b - a);
      return y > lo0 + (lo1 - lo0) * f + 1e-6 && y < hi0 + (hi1 - hi0) * f - 1e-6;
    };
    for (const g of l.gates) {
      const u = g.at[g.axis === 0 ? 2 : 0],
        y = g.at[1],
        half = g.width / 2;
      const atFrame = l.walls.filter(
        (w) =>
          w.plane.axis === g.axis && Math.abs(w.plane.at - g.at[g.axis]) <= g.depth / 2 + 0.0001,
      );
      for (const side of [-1, 1])
        for (const h of [0.08, 0.9, 2.2]) {
          expect(
            atFrame.some((w) => occupies(w.p, u + side * (half + 0.057), y + h)),
            g.id,
          ).toBe(false);
        }
      for (const sample of [u - half * 0.8, u, u + half * 0.8]) {
        expect(
          atFrame.some((w) => occupies(w.p, sample, y + g.height + 0.08)),
          g.id,
        ).toBe(false);
      }
    }
  });
  it("matches the measured crown without adding a foot route to the gate", () => {
    const l = surveyedLayout(),
      [nose, cap] = l.cowls;
    expect(nose && cap).toBeDefined();
    if (!nose || !cap) throw new Error("No crown modules");
    expect(nose.width).toBeCloseTo(5.6, 10);
    expect(nose.at[1] + nose.rise).toBeCloseTo(cap.at[1], 10);
    expect(nose.at[2] - nose.run).toBeCloseTo(cap.at[2], 10);
    expect(nose.at[1] - nose.depth).toBeGreaterThan(2.5);
    expect(cap.run).toBeCloseTo(0.2, 10);
    expect(buildStructure(l, 2).ports.some((p) => p.part.includes("cowl"))).toBe(false);
  });
  it("fits the surveyed conduit and light into their actual ceiling datum", () => {
    const plan = surveyedLayout(),
      sys = plan.systems!;
    const q = sys.conduit,
      a = elbows(q, 4),
      b = elbows(q, 16);
    expect(a[0]).toEqual(b[0]);
    expect(a.at(-1)).toEqual(b.at(-1));
    expect(a[1]?.at).toEqual(b[1]?.at);
    const [x, y, z] = q.bendCentre;
    expect(a[1]?.at).toEqual([x, y, z + q.radius]);
    expect(a.at(-2)?.at).toEqual([x + q.radius, y, z]);
    expect(q.ceilingY).toBeCloseTo(4.7, 10);
    expect(q.ceilingY - (y + q.radius)).toBeCloseTo(0.2, 10);
    const [x0, x1, z0, z1] = sys.soffit.p;
    for (const [x, y, z] of q.supports) {
      expect(x > x0 && x < x1 && z > z0 && z < z1).toBe(true);
      expect(y + q.radius < sys.soffit.y).toBe(true);
    }
    const near = buildStructure(plan, 0),
      far = buildStructure(plan, 2);
    expect(near.lights).toEqual(far.lights);
    expect(near.lights).toHaveLength(2);
    expect(near.lights.every((s) => s.at[1] < sys.coffer.lensY)).toBe(true);
    expect(
      near.meshes.some((m) =>
        (m.surfaces ?? []).some((s) => s.part.includes("structure.pipe.elbow.hanger.h5.plate")),
      ),
    ).toBe(true);
    expect(
      near.meshes.some((m) =>
        (m.surfaces ?? []).some((s) => s.part === "structure.luminaire.workroom.lens"),
      ),
    ).toBe(true);
  });
  it("uses analytic tube normals without changing contacts or caps", () => {
    const l = surveyedLayout(),
      n = buildStructure(l, 0),
      pipe = n.meshes.find((x) => x.material.endsWith("-conduit"))!;
    expect(pipe).toBeDefined();
    const [x, y, z] = l.systems!.conduit.start;
    let seen = 0;
    for (let i = 0; i < pipe.positions.length; i += 3) {
      if (!close(pipe.positions[i]!, x)) continue;
      const u = pipe.positions[i + 1]! - y,
        v = pipe.positions[i + 2]! - z,
        R = Math.hypot(u, v);
      expect(R).toBeCloseTo(0.4, 5);
      expect(pipe.normals?.[i]).toBeCloseTo(0, 6);
      expect(pipe.normals?.[i + 1]).toBeCloseTo(u / R, 5);
      expect(pipe.normals?.[i + 2]).toBeCloseTo(v / R, 5);
      seen++;
    }
    expect(seen).toBeGreaterThan(64);
    const ring = elbows(l.systems!.conduit, 4)[1]!;
    expect(conduitNormal(ring, 0, 32)).toEqual(conduitNormal(ring, 32, 32));
    expect(n.lights).toEqual(buildStructure(l, 2).lights);
  });
  it("fits the authored cargo extents while retaining the approach", () => {
    const l = surveyedLayout(),
      r = buildStructure(l, 0),
      nearGate = l.gates.find((g) => g.id.endsWith("0175"))!;
    const seen = l.cargo ?? [];
    expect(seen.map((c) => c.id.slice(-4))).toEqual(["0191", "0192", "0193"]);
    for (const c of seen) {
      const lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      for (const m of r.meshes)
        for (const a of m.surfaces ?? []) {
          if (!a.part.startsWith(c.id + ".")) continue;
          for (let i = a.firstIndex; i < a.firstIndex + a.indexCount; i++)
            for (let k = 0; k < 3; k++) {
              const p = m.positions[3 * (m.indices[i] ?? NaN) + k] ?? NaN;
              lo[k] = Math.min(lo[k] ?? Infinity, p);
              hi[k] = Math.max(hi[k] ?? -Infinity, p);
            }
        }
      const [x, y, z] = c.at;
      expect(lo[0]).toBeCloseTo(x - c.width * 0.5, 5);
      expect(hi[0]).toBeCloseTo(x + c.width * 0.5, 5);
      expect(lo[1]).toBeCloseTo(y, 5);
      expect(hi[1]).toBeCloseTo(y + c.height, 5);
      expect(lo[2]).toBeCloseTo(z - c.depth * 0.5, 5);
      expect(hi[2]).toBeCloseTo(z + c.depth * 0.5, 5);
      expect(hasDeck(l, x, z, 0) || hasDeck(l, x, z, 0.05)).toBe(true);
      expect(nearGate.at[2] - (hi[2] ?? Infinity)).toBeGreaterThan(3);
    }
  });
  it("checks original far lens edge has noncoincident solid depths", () => {
    const l = surveyedLayout(),
      coffer = l.systems!.coffer;
    const targetX = (coffer.border[0]![0] + coffer.border[1]![0]) * 0.5 + 0.037;
    const rimZ = (coffer.border[0]![1] + coffer.lens[0]![1]) * 0.5;
    const nearLensZ = coffer.lens[0]![1] + 0.031;
    const out = buildStructure(l, 0);
    const sample = (x: number, z: number) => {
      const cuts: { y: number; part: string }[] = [];
      for (const m of out.meshes)
        for (const r of m.surfaces ?? []) {
          if (!r.part.startsWith(coffer.id) && !r.part.startsWith("structure.soffit")) continue;
          for (let t = r.firstIndex; t < r.firstIndex + r.indexCount; t += 3) {
            const i = (m.indices[t] ?? NaN) * 3,
              j = (m.indices[t + 1] ?? NaN) * 3,
              k = (m.indices[t + 2] ?? NaN) * 3;
            const ax = m.positions[i] ?? NaN,
              ay = m.positions[i + 1] ?? NaN,
              az = m.positions[i + 2] ?? NaN;
            const ux = (m.positions[j] ?? NaN) - ax,
              uy = (m.positions[j + 1] ?? NaN) - ay,
              uz = (m.positions[j + 2] ?? NaN) - az;
            const vx = (m.positions[k] ?? NaN) - ax,
              vy = (m.positions[k + 1] ?? NaN) - ay,
              vz = (m.positions[k + 2] ?? NaN) - az;
            const d = ux * vz - uz * vx;
            if (Math.abs(d) < 1e-8) continue;
            const f = ((x - ax) * vz - (z - az) * vx) / d,
              g = (ux * (z - az) - uz * (x - ax)) / d;
            if (f > 1e-6 && g > 1e-6 && f + g < 1 - 1e-6)
              cuts.push({ y: ay + f * uy + g * vy, part: r.part });
          }
        }
      return cuts.sort((a, b) => a.y - b.y);
    };
    const a = sample(targetX, rimZ),
      b = sample(targetX, nearLensZ);
    expect(a[0]?.part).toContain(".rim.");
    expect(a[0]?.y).toBeCloseTo(coffer.underY, 5);
    expect(b[0]?.part.endsWith(".lens")).toBe(true);
    expect(b[0]?.y).toBeCloseTo(coffer.lensY, 5);
    expect(a.every((c, i) => i === 0 || c.y - (a[i - 1]?.y ?? 0) > 0.09)).toBe(true);
    expect(b.every((c, i) => i === 0 || c.y - (b[i - 1]?.y ?? 0) > 0.09)).toBe(true);
  });
  it("keeps the surveyed 0270–0276 corner floor and eye-level links open", () => {
    const l = surveyedLayout(),
      plan = l.junction!,
      m = buildStructure(l, 2);
    expect(plan.ceiling).toHaveLength(3);
    expect(plan.strips).toHaveLength(2);
    expect(plan.ceiling.every((s) => close(s.y, 2.5))).toBe(true);
    expect(plan.strips.every((s) => close(s.lensY, 2.4))).toBe(true);
    const [i, r] = plan.strips;
    expect(i!.p[1]).toBe(r!.p[0]);
    const stations = plan.walkingCentreline;
    for (let i = 1; i < stations.length; i++) {
      const a = stations[i - 1]!,
        b = stations[i]!;
      for (let j = 0; j <= 16; j++) {
        const s = j / 16,
          x = a[0] + (b[0] - a[0]) * s,
          z = a[2] + (b[2] - a[2]) * s;
        expect(hasDeck(l, x, z, 0)).toBe(true);
      }
      const roomContact = m.contact,
        dx = b[0] - a[0],
        dz = b[2] - a[2];
      const start = [a[0], 1.6, a[2]] as const;
      for (let k = 0; k < roomContact.length; k += 9) {
        const x0 = roomContact[k]!,
          y0 = roomContact[k + 1]!,
          z0 = roomContact[k + 2]!;
        const ux = roomContact[k + 3]! - x0,
          uy = roomContact[k + 4]! - y0,
          uz = roomContact[k + 5]! - z0;
        const vx = roomContact[k + 6]! - x0,
          vy = roomContact[k + 7]! - y0,
          vz = roomContact[k + 8]! - z0;
        const qx = -dz * vy,
          qy = dz * vx - dx * vz,
          qz = dx * vy,
          det = ux * qx + uy * qy + uz * qz;
        if (Math.abs(det) < 1e-9) continue;
        const sx = start[0] - x0,
          sy = start[1] - y0,
          sz = start[2] - z0;
        const u = (sx * qx + sy * qy + sz * qz) / det;
        const px = sy * uz - sz * uy,
          py = sz * ux - sx * uz,
          pz = sx * uy - sy * ux,
          v = (dx * px + dz * pz) / det;
        const t = (vx * px + vy * py + vz * pz) / det;
        if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-7 && v >= -1e-7 && u + v <= 1 + 1e-7)
          throw new Error(
            "Unexpected structural contact at surveyed corridor turn: segment " +
              i +
              " fraction " +
              t,
          );
      }
    }
  });
  it("opens and closes both measured paired hatches in the native typed reducer", () => {
    const l = surveyedLayout(),
      near = buildStructure(l, 0),
      far = buildStructure(l, 2);
    expect(near.mechanisms).toEqual(far.mechanisms);
    expect(near.mechanisms.controls.map((c) => c.path)).toEqual([["d0270"], ["d0276"]]);
    const owners = new Set(
      near.meshes.flatMap((m) => (m.surfaces ?? []).map((s) => s.sourcePart ?? s.part)),
    );
    validateMechanismManifest(near.mechanisms, owners);
    for (const ctl of near.mechanisms.controls) {
      const state = createMechanismState(near.mechanisms),
        id = ctl.path?.[0],
        g = l.gates.find((q) => q.id.endsWith(id ?? "not-a-gate"))!;
      const i = g.axis === 0 ? 2 : 0,
        u = g.at[i],
        leaves = ctl.outputs.filter((a) => a.part.includes(".leaf."));
      expect(leaves).toHaveLength(2);
      expect(state.read(ctl, 0).current).toBe(1);
      expect(owners.has(g.id + ".indicator")).toBe(true);
      const check = (when: number, expectedOpen: boolean) => {
        const poses = state.poses(when);
        for (const [j, leaf] of leaves.entries()) {
          const d = poses.find((p) => p.part === leaf.part)?.translation ?? [0, 0, 0];
          expect(Math.abs(d[g.axis]) + Math.abs(d[1])).toBeLessThan(1e-9);
          const x = near.meshes
            .filter((m) => m.part === leaf.part)
            .flatMap((m) =>
              Array.from(m.positions)
                .filter((_, k) => k % 3 === i)
                .map((v) => v + d[i]),
            );
          expect(x.length).toBeGreaterThan(30);
          const low = Math.min(...x),
            high = Math.max(...x),
            side = j === 0 ? -1 : 1;
          const insideAperture = high > u - g.width * 0.5 && low < u + g.width * 0.5;
          if (expectedOpen) expect(insideAperture).toBe(false);
          else {
            expect(insideAperture).toBe(true);
            expect(low < u + side * g.width * 0.26 && high > u + side * g.width * 0.26).toBe(true);
          }
        }
      };
      check(0, true);
      state.setTarget(ctl, 0, 10);
      expect(state.read(ctl, 10 + Math.round(ctl.durationTicks / 2)).current).toBeCloseTo(0.5, 4);
      check(10 + ctl.durationTicks, false);
      state.setTarget(ctl, 1, 10 + ctl.durationTicks);
      check(10 + ctl.durationTicks * 2, true);
      const other = near.mechanisms.controls.find((a) => a !== ctl)!;
      expect(state.read(other, 10 + ctl.durationTicks * 2).current).toBe(1);
    }
    expect(near.contact).toEqual(far.contact);
  });
  it("retains the original overhead volumes at three source heights", () => {
    const l = surveyedLayout(),
      roof = l.roof!;
    const volumes = new Set(roof.map((s) => s.id.split(".")[2]));
    expect(volumes.size).toBe(8);
    expect(roof).toHaveLength(24);
    expect(new Set(roof.map((s) => s.id)).size).toBe(roof.length);
    expect([...new Set(roof.map((s) => Number(s.y.toFixed(3))))].sort((a, b) => a - b)).toEqual([
      4.7, 8.7, 18.3,
    ]);
    const area = roof.reduce((sum, s) => {
      const [a, b, c, d, e, f] = s.p;
      return sum + (b - a) * (d - c + f - e) * 0.5;
    }, 0);
    expect(area).toBeCloseTo(34465952 * metresPerUnit * metresPerUnit, 6);
    expect(l.ramps.map((r) => r.at).every((q) => q[1] < 4.7)).toBe(true);
    expect(l.junction?.ceiling.every((c) => c.y < 4.7)).toBe(true);
  });
  it("keeps the full Y8/Y12 footprint signature independent from the new ceiling stock", () => {
    const l = surveyedLayout(),
      W = 316,
      H = 627,
      cell = 16,
      sx = 1024,
      sz = -7024;
    const expected = new Uint8Array(W * H),
      actual = new Uint8Array(W * H);
    const mark = (
      bits: Uint8Array,
      x0: number,
      x1: number,
      z0: number,
      z1: number,
      test: (x: number, z: number) => boolean,
    ) => {
      const xMin = Math.max(0, Math.floor((x0 - sx) / cell)),
        xMax = Math.min(W - 1, Math.floor((x1 - sx) / cell));
      const zMin = Math.max(0, Math.floor((z0 - sz) / cell)),
        zMax = Math.min(H - 1, Math.floor((z1 - sz) / cell));
      for (let x = xMin; x <= xMax; x++)
        for (let z = zMin; z <= zMax; z++)
          if (test(sx + (x + 0.5) * cell, sz + (z + 0.5) * cell)) bits[z * W + x] = 1;
    };
    // Independent polygon half-plane test over the frozen source station
    // rows. It does not use the module's floor predicate or storage order.
    for (const [y, paint, a, b, c, d, e, f] of surveyedStationRows) {
      if (y !== 8 && y !== 12) continue;
      const corners = [
        [a, c],
        [b, e],
        [b, f],
        [a, d],
      ] as const;
      mark(expected, a, b, Math.min(c, e), Math.max(d, f), (x, z) =>
        corners.every(([u, v], i) => {
          const [p, q] = corners[(i + 1) % 4]!;
          return (p - u) * (z - v) - (q - v) * (x - u) >= -1e-5;
        }),
      );
    }
    // The built plans are already metre-space. Reverse the transform
    // before comparison with the original 20 cm origin-aligned lattice.
    const X = (x: number) => x / metresPerUnit + surveyOrigin[0];
    const Z = (z: number) => z / metresPerUnit + surveyOrigin[2];
    for (const d of l.floors) {
      if (d.id.endsWith(".threshold") || !(close(d.y, 0) || close(d.y, 0.05))) continue;
      const [a, b, c, e, f, g] = d.p,
        x0 = X(a),
        x1 = X(b);
      mark(actual, x0, x1, Math.min(Z(c), Z(f)), Math.max(Z(e), Z(g)), (x, z) => {
        if (x < x0 - 1e-6 || x > x1 + 1e-6) return false;
        const v = Z(c + ((f - c) * (x - x0)) / (x1 - x0)),
          w = Z(e + ((g - e) * (x - x0)) / (x1 - x0));
        return z >= v - 1e-6 && z <= w + 1e-6;
      });
    }
    expect(expected.reduce((a, b) => a + b, 0)).toBe(122675);
    let mismatch = 0;
    for (let i = 0; i < expected.length; i++) if (expected[i] !== actual[i]) mismatch++;
    expect(mismatch).toBe(0);
  });
  it("owns each coplanar ceiling strip once across the room junctions", () => {
    const l = surveyedLayout();
    const roof = [
      ...(l.roof ?? []),
      ...(l.junction?.ceiling ?? []),
      ...(l.systems ? [l.systems.soffit] : []),
    ];
    type P2 = readonly [number, number];
    const polygon = ([a, b, c, d, e, f]: readonly [
      number,
      number,
      number,
      number,
      number,
      number,
    ]): P2[] => [
      [a, c],
      [b, e],
      [b, f],
      [a, d],
    ];
    const side = ([x, y]: P2, [u, v]: P2, [s, t]: P2) => (u - x) * (t - y) - (v - y) * (s - x);
    const overlap = (a: P2[], b: P2[]) => {
      let poly = a;
      for (let i = 0; i < b.length; i++) {
        const p = b[i]!,
          q = b[(i + 1) % b.length]!,
          out: P2[] = [];
        for (let j = 0; j < poly.length; j++) {
          const r = poly[j]!,
            s = poly[(j + 1) % poly.length]!,
            d = side(p, q, r),
            e = side(p, q, s);
          if (d >= -1e-12) out.push(r);
          if (d >= -1e-12 !== e >= -1e-12 && Math.abs(d - e) > 1e-14) {
            const t = d / (d - e);
            out.push([r[0] + (s[0] - r[0]) * t, r[1] + (s[1] - r[1]) * t]);
          }
        }
        poly = out;
      }
      return (
        Math.abs(
          poly.reduce((sum, [x, z], i) => {
            const [u, v] = poly[(i + 1) % poly.length]!;
            return sum + x * v - z * u;
          }, 0),
        ) / 2
      );
    };
    for (let i = 0; i < roof.length; i++)
      for (let j = i + 1; j < roof.length; j++) {
        const a = roof[i]!,
          b = roof[j]!;
        if (close(a.y, b.y))
          expect(overlap(polygon(a.p), polygon(b.p)), a.id + " " + b.id).toBeLessThan(1e-7);
      }
  });
  it("seats five surveyed posts against both floor and catwalk without inventing a route", () => {
    const l = surveyedLayout(),
      posts = l.posts ?? [];
    expect(posts).toHaveLength(5);
    for (const p of posts) {
      const [x, y, z] = p.at;
      expect(hasDeck(l, x, z, 0)).toBe(true);
      expect(hasDeck(l, x, z, 3.2)).toBe(true);
      for (const deck of l.floors.filter((f) => close(f.y, 3.2)))
        expect(deck.y - deck.depth).toBeCloseTo(y + p.deckUnderside, 10);
      expect(p.postSeparation - p.postWidth).toBeCloseTo(0.2, 10);
    }
    const m = buildStructure(l, 0);
    expect(m.ports.some((p) => p.part.startsWith("structure.support."))).toBe(false);
    expect(m.meshes.some((k) => k.surfaces?.some((r) => r.part.endsWith("s4.bearing")))).toBe(true);
  });
  it("makes structural part IDs and port owners independent of batching", async () => {
    const a = surveyedLayout();
    const data = buildStructure(a, 0);
    const reverse = { ...a, floors: [...a.floors].reverse(), walls: [...a.walls].reverse() };
    const fromReverse = buildStructure(reverse, 0);
    const all = (x: typeof data) =>
      [...new Set(x.meshes.flatMap((m) => m.surfaces?.map((p) => p.part) ?? []))].sort();
    expect(all(data)).toEqual(all(fromReverse));
    const { construction, geometry } = await structuralContract(
      a,
      data.meshes,
      data.contact,
      data.ports,
      0,
    );
    const ids = new Set(construction.parts.map((x) => x.id));
    const keys = new Set(levelSymbols.map((x) => x.id));
    expect(construction.attachments).toHaveLength(26);
    expect(construction.attachments.every((x) => ids.has(x.part))).toBe(true);
    expect(
      construction.parts.every((x) => keys.has(x.type) && (!x.parent || ids.has(x.parent))),
    ).toBe(true);
    expect(
      construction.slots.every(
        (x) => ids.has(x.part) && keys.has(x.appearance) && keys.has(x.substance),
      ),
    ).toBe(true);
    expect(geometry.reduce((a, b) => a + b.indices.length / 3, 0)).toBe(data.tri);
    expect(new Set(construction.parts.map((p) => p.id)).size).toBe(construction.parts.length);
    for (const p of construction.parts) expect(p.pose.position.every(Number.isFinite)).toBe(true);
    const alt = alternateLayout(),
      other = buildStructure(alt, 1);
    const x = await structuralContract(alt, other.meshes, other.contact, other.ports, 1);
    expect(x.construction.attachments).toHaveLength(6);
    expect(x.construction.lods[1]?.exactParts.length).toBeGreaterThan(10);
  });
  it("keeps the two surveyed east instruments seated, correctly faced, and ornament-only",async()=>{
    const l=surveyedLayout(),near=buildStructure(l,0),far=buildStructure(l,2), s=l.consoles ?? [];
    expect(s.map(c=>c.id.split(".").at(-1))).toEqual(["s0143","s0144"]);
    for(const [i,o] of s.entries()){
      const x=i===0?4900:4968,z=i===0?-3604:-3328;
      expect(o.at[0]).toBeCloseTo((x-surveyOrigin[0])*metresPerUnit,11);
      expect(o.at[2]).toBeCloseTo((z-surveyOrigin[2])*metresPerUnit,11);
      expect(o.yaw).toBeCloseTo((i===0?-1:1)*Math.PI/4,11);
      expect(o.faces).toHaveLength(i===0?4:1);
      expect(near.mechanisms.controls.some(c=>c.outputs.some(p=>p.part.startsWith(o.id)))).toBe(false);
      for(const a of [-1,1])for(const b of [-1,1]){
        const p=consoleFrame(o,[a*.42*o.width,0,b*.42*o.length]);
        expect(hasDeck(l,p[0],p[2],o.at[1])).toBe(true);
      }
      let bound=0;
      const c=Math.cos(o.yaw), d=Math.sin(o.yaw);
      for(const m of near.meshes)for(const r of m.surfaces??[]){
        if(!r.part.startsWith(o.id+"."))continue;
        for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k++){
          const vi=3*(m.indices[k]??NaN),x=(m.positions[vi]??NaN)-o.at[0],z=(m.positions[vi+2]??NaN)-o.at[2];
          const y=(m.positions[vi+1]??NaN)-o.at[1],u=c*x-d*z,w=d*x+c*z;
          if(!(Math.abs(u)<=o.width*.5+.001 && Math.abs(w)<=o.length*.5+.001 && y>=-.00001&&y<=o.height+.00001))
            throw new Error("Instrument exceeds its measured stock envelope: "+r.part);
          bound++;
        }
      }
      expect(bound).toBeGreaterThan(60);
      for(const f of o.faces){
        const panel=o.id+".instrument."+f.id+".glass", m=near.meshes.find(m=>m.surfaces?.some(s=>s.part===panel));
        const r=m?.surfaces?.find(s=>s.part===panel),vi=3*(m?.indices[r?.firstIndex??-1]??NaN),normal=m?.normals?.subarray(vi,vi+3);
        if(!normal||normal.length!==3)throw Error("No visible panel front");
        const X=1,Y=-f.slopeY,Z=-f.slopeZ,dn=Math.hypot(X,Y,Z),expected=[(c*X+d*Z)/dn,Y/dn,(-d*X+c*Z)/dn];
        expect(expected.reduce((sum,k,j)=>sum+k*normal[j]!,0)).toBeGreaterThan(.999);
      }
    }
    const appearance=(p:string)=>near.meshes.reduce((n,m)=>n+(m.surfaces??[]).filter(r=>r.part.startsWith("structure.console.")&&r.part.includes(p)).length,0);
    expect(appearance(".switch.")).toBeGreaterThan(0);
    expect(far.meshes.some(m=>m.surfaces?.some(s=>s.part.startsWith("structure.console.")&&s.part.includes(".switch.")))).toBe(false);
    expect(near.contact).toEqual(far.contact);
    const signed=await structuralContract(l,near.meshes,near.contact,near.ports,0);
    expect(signed.construction.parts.filter(p=>p.type.endsWith(".console-display-cover"))).toHaveLength(5);
  });

  it("protects an unobstructed 1.6 metre high approach across 0161",()=>{
    const l=surveyedLayout(),g=l.gates.find(g=>g.id.endsWith("0161"))!,m=buildStructure(l,2);
    expect(g.axis).toBe(2);
    for(const i of [-.8,-.5,0,.5,.8])for(const j of [-.4,-.2,0,.2,.4]) {
      expect(hasDeck(l,g.at[0]+i,g.at[2]+j,0)||hasDeck(l,g.at[0]+i,g.at[2]+j,.05)).toBe(true);
    }
    for(const i of [-.8,-.5,0,.5,.8]){
      const x=g.at[0]+i,y=1.6;
      for(let k=0;k<m.contact.length;k+=9){
        const ax=m.contact[k]!,ay=m.contact[k+1]!,az=m.contact[k+2]!;
        const ux=m.contact[k+3]!-ax,uy=m.contact[k+4]!-ay,uz=m.contact[k+5]!-az;
        const vx=m.contact[k+6]!-ax,vy=m.contact[k+7]!-ay,vz=m.contact[k+8]!-az;
        const D=ux*vy-uy*vx;if(Math.abs(D)<1e-7)continue;
        const a=((x-ax)*vy-(y-ay)*vx)/D,b=(ux*(y-ay)-uy*(x-ax))/D;
        if(a<-1e-7||b<-1e-7||a+b>1+1e-7)continue;
        const z=az+a*uz+b*vz;
        if(Math.abs(z-g.at[2])<.4)throw new Error("Solid stock cuts the 0161 approach");
      }
    }
  });


  it("gives the exact deep 0161 jambs and soffit one owner on all three LODs", () => {
    const l = surveyedLayout(), portal = l.gates.find((g) => g.id.endsWith("d0161"))!;
    const [x, y, z] = portal.at, half = portal.width / 2, rise = portal.height, depth = 0.3;
    expect(portal.surroundDepth).toBeCloseTo(depth, 10);
    expect(portal.depth).toBeCloseTo(0.2, 10);
    expect(sockets(portal, -1).at[2]).toBeCloseTo(z - 0.1, 10);
    expect(sockets(portal, 1).at[2]).toBeCloseTo(z + 0.1, 10);
    const frameOwners=l.walls.filter(w=>w.plane.axis===portal.axis
      &&close(Math.abs(w.plane.at-z),depth/2)
      &&w.p[0]<=x+half+1e-7&&w.p[1]>=x-half-1e-7);
    expect(frameOwners.filter((w) => w.joins?.coveredBottom
      &&close(w.p[2],y+rise)&&close(w.p[4],y+rise))).toHaveLength(2);
    expect(frameOwners.filter((w) => w.joins?.lowU || w.joins?.highU)).toHaveLength(4);
    type P2 = readonly [number, number];
    const clippedArea = (start: P2[], bounds: readonly [number, number, number, number]) => {
      let poly = start;
      for (const [axis, edge, sign] of [[0, bounds[0], 1], [0, bounds[1], -1], [1, bounds[2], 1], [1, bounds[3], -1]] as const) {
        const clip: P2[] = [];
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
          const aSide = (a[axis] - edge) * sign, bSide = (b[axis] - edge) * sign;
          if (aSide >= 0) clip.push(a);
          if ((aSide >= 0) !== (bSide >= 0)) {
            const k = aSide / (aSide - bSide);
            clip.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
          }
        }
        poly = clip;
      }
      return Math.abs(poly.reduce((a, v, i, p) => {
        const b = p[(i + 1) % p.length]!;
        return a + v[0] * b[1] - v[1] * b[0];
      }, 0)) / 2;
    };
    for (const lod of [0, 1, 2] as const) {
      const built = buildStructure(l, lod);
      for (const [axis, plane, along, min, max, part, area, normal] of [
        [0, x-half, 1, y, y+rise, "left", 0.75, 1],
        [0, x+half, 1, y, y+rise, "right", 0.75, -1],
        [1, y+rise, 0, x-half, x+half, "header", 0.72, -1],
      ] as const) {
        const patches: { part: string; a: number }[] = [];
        for (const m of built.meshes)
          for (const r of m.surfaces ?? [])
            for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k += 3) {
              const [a, b, c] = [3 * m.indices[k]!, 3 * m.indices[k + 1]!, 3 * m.indices[k + 2]!] as const;
              if (![a, b, c].every((i) => close(m.positions[i + axis]!, plane))) continue;
              const q = [a, b, c].map((i): P2 => [m.positions[i + along]!, m.positions[i + 2]!]);
              const hit = clippedArea(q, [min, max, z - depth / 2, z + depth / 2]);
              if (hit < 1e-5) continue;
              patches.push({ part: r.part, a: hit });
              if (r.part === portal.id + "." + part) expect(m.normals?.[a + axis]).toBeCloseTo(normal, 5);
            }
        expect(new Set(patches.map((p) => p.part))).toEqual(new Set([portal.id + "." + part]));
        expect(patches.reduce((a, b) => a + b.a, 0)).toBeCloseTo(area, 4);
      }
    }
  });

  it("puts the documented 0.70 m east plinth and its tapered miter on the original floor", () => {
    const l = surveyedLayout(), p = l.plinths?.[0]!;
    const near = buildStructure(l, 0), far = buildStructure(l, 2);
    const x = (v: number) => (v - surveyOrigin[0]) * metresPerUnit;
    const z = (v: number) => (v - surveyOrigin[2]) * metresPerUnit;
    expect(p.height).toBeCloseTo(0.7, 9);
    expect(p.rim[4]).toEqual([x(4848), z(-3424)]);
    expect(p.rim[5]).toEqual([x(5224), z(-3048)]);
    expect(p.rim[5]![0] - p.rim[4]![0]).toBeCloseTo(p.rim[5]![1] - p.rim[4]![1], 10);
    expect(hasDeck(l, x(4768), z(-3456), 0)).toBe(false);
    expect(near.contact).toEqual(far.contact);
    let caps = 0, risers = 0, topArea = 0;
    for (const [a, b, c, d, e, f] of p.caps) {
      const posX = (a + b) / 2, posZ = (c + d + e + f) / 4;
      expect(hasDeck(l, posX, posZ, 0), "unsupported plinth cap").toBe(true);
    }
    for (const m of near.meshes)
      for (const r of m.surfaces ?? []) {
        if (!r.part.startsWith(p.id + ".")) continue;
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i += 3) {
          const [a, b, c] = [3 * m.indices[i]!, 3 * m.indices[i + 1]!, 3 * m.indices[i + 2]!] as const;
          const height = [a, b, c].map((n) => m.positions[n + 1]!);
          if (r.part.includes(".cap.")) {
            caps++;
            expect(height.every((v) => close(v, 0.7))).toBe(true);
            expect(m.normals?.[a + 1]).toBeCloseTo(1, 6);
            const area = ((m.positions[b + 2]! - m.positions[a + 2]!) * (m.positions[c]! - m.positions[a]!)
              - (m.positions[b]! - m.positions[a]!) * (m.positions[c + 2]! - m.positions[a + 2]!)) / 2;
            expect(area).toBeGreaterThan(0);
            topArea += area;
          } else {
            risers++;
            expect(close(Math.min(...height), 0) && close(Math.max(...height), 0.7)).toBe(true);
          }
        }
      }
    expect(caps).toBe(8);
    expect(risers).toBe(14);
    expect(topArea).toBeCloseTo(27552 * metresPerUnit ** 2, 4);
  });


  it("finds only the three real catwalk ladders and connects supported landings", async () => {
    const l = surveyedLayout(), ladders = l.ladders ?? [];
    const near = buildStructure(l, 0), far = buildStructure(l, 2);
    expect(ladders).toHaveLength(3);
    expect(near.contact).toEqual(far.contact);
    expect(near.ports).toHaveLength(26);
    expect(near.ports.some((p) => p.part.startsWith("structure.ladder"))).toBe(false);
    expect(near.mechanisms.controls.some((c) => c.outputs.some((p) => p.part.includes("ladder")))).toBe(false);
    const source = [[1728, -3624, 0], [2368, -2984, Math.PI / 2], [3752, -1728, Math.PI / 2]];
    const at = (x: number, y: number, z: number): readonly [number, number, number] => [
      (x - surveyOrigin[0]) * metresPerUnit, (y - surveyOrigin[1]) * metresPerUnit,
      (z - surveyOrigin[2]) * metresPerUnit,
    ];
    const contactTouches = (p: typeof ladders[number], u: number, h: number, v0: number, v1: number) => {
      const [x, y, z] = ladderPoint(p, [u, h, 0]), c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      const map = (i: number): readonly [number, number, number] => {
        const a = far.contact[i]! - x, b = far.contact[i + 2]! - z;
        return [a * c + b * s, far.contact[i + 1]! - y, b * c - a * s];
      };
      for (let i = 0; i < far.contact.length; i += 9) {
        const [ax, ay, az] = map(i), [bx, by, bz] = map(i + 3), [cx, cy, cz] = map(i + 6);
        const dx = bx - ax, dy = by - ay, ex = cx - ax, ey = cy - ay;
        const den = dx * ey - dy * ex;
        if (Math.abs(den) <= 1e-9) continue;
        const a = (-ax * ey + ay * ex) / den, b = (-ay * dx + ax * dy) / den;
        if (a < -1e-7 || b < -1e-7 || a + b > 1 + 1e-7) continue;
        const hit = az + a * (bz - az) + b * (cz - az);
        if (hit > v0 && hit < v1) return true;
      }
      return false;
    };
    for (const [i, p] of ladders.entries()) {
      const [x, z, yaw] = source[i]!;
      expect(p.at).toEqual(at(x!, 8, z!));
      expect(p.yaw).toBeCloseTo(yaw!, 10);
      expect(p.landing).toBeCloseTo(3.2, 10);
      expect(p.railRise).toBeCloseTo(3.3, 10);
      expect(2 * (p.railHalfSpacing - p.railRadiusAcross)).toBeCloseTo(0.6, 10);
      const rungs = new Map<string, number[]>();
      let feet = 0, rails = 0;
      for (const m of near.meshes)
        for (const r of m.surfaces ?? []) {
          if (!r.part.startsWith(p.id + ".")) continue;
          if (r.part.includes(".foot.")) feet++;
          if (r.part.includes(".rail.")) rails++;
          if (r.part.includes(".rung.")) {
            const y: number[] = [];
            for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k++) y.push(m.positions[3 * m.indices[k]! + 1]!);
            expect(y.length).toBeGreaterThan(15);
            rungs.set(r.part, [Math.min(...y), Math.max(...y)]);
          }
        }
      expect(feet).toBe(2);
      expect(rails).toBe(2);
      expect(rungs.size).toBe(7);
      for (let n = 0; n < 7; n++) {
        const [bottom, top] = rungs.get(p.id + ".rung.r" + n)!;
        expect(bottom).toBeCloseTo((48 + n * 32 - 8) * metresPerUnit, 5);
        expect(top).toBeCloseTo((56 + n * 32 - 8) * metresPerUnit, 5);
      }
      for (const u of [-0.18, 0, 0.18]) {
        const land = ladderPoint(p, [u, p.landing, 0.24]);
        expect(hasDeck(l, land[0], land[2], land[1]), p.id + " walk contact").toBe(true);
        expect(contactTouches(p, u, p.landing + 0.06, -0.24, 0.24), p.id + " clear top inlet").toBe(false);
      }
      for (const u of [-p.railHalfSpacing, p.railHalfSpacing]) {
        const foot = ladderPoint(p, [u, 0, -0.075]);
        expect(hasDeck(l, foot[0], foot[2], foot[1]), p.id + " foot seat").toBe(true);
      }
      expect(contactTouches(p, 0, p.firstRung, -0.18, 0.06), p.id + " real contact rung").toBe(true);
      expect(contactTouches(p, 0, p.firstRung + p.rungPitch / 2, -0.18, 0.06), p.id + " free rung gap").toBe(false);
    }
    const contract = await structuralContract(l, near.meshes, near.contact, near.ports, 0);
    expect(contract.construction.parts.filter((p) => p.type.endsWith(".ladder-rung"))).toHaveLength(21);
  });

  it("reuses the ladder stock at a different orientation and pitch", () => {
    const stock = surveyedLayout().ladders![0]!;
    const w = new Structure(), custom = { ...stock, id: "structure.ladder.custom", at: [2, 1, -3] as const,
      yaw: Math.PI, rungPitch: 0.34, rungCount: 8, landing: 3.3, railRise: 3.5 };
    ladderModule(w, custom);
    expect(ladderPoint(custom, [0, custom.landing, 0.5])).toEqual([2, 4.3, -3.5]);
    expect(new Set(w.draws().flatMap(m => m.surfaces?.map(s => s.part).filter(p => p.includes(".rung.")) ?? [])).size).toBe(8);
    expect(() => ladderModule(w, { ...custom, rungPitch: 0.02 })).toThrow(/ladder envelope/);
  });

  it("reduces only the Far ladder radial draw, not its semantic parts, extrema or contact", () => {
    const l = surveyedLayout(), [near, mid, far] = ([0, 1, 2] as const).map((lod) => buildStructure(l, lod));
    if (!near || !mid || !far) throw Error("Missing geometry tier");
    const gather = (draw: typeof near) => {
      const parts = new Map<string, { min: number[]; max: number[]; triangles: number }>();
      for (const m of draw.meshes) for (const r of m.surfaces ?? []) {
        if (!r.part.startsWith("structure.ladder.") || r.part.includes(".foot.")) continue;
        const stat = parts.get(r.part) ?? { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity], triangles: 0 };
        for (let k = r.firstIndex; k < r.firstIndex + r.indexCount; k++) {
          const v = 3 * m.indices[k]!;
          for (const axis of [0, 1, 2] as const) {
            stat.min[axis] = Math.min(stat.min[axis]!, m.positions[v + axis]!);
            stat.max[axis] = Math.max(stat.max[axis]!, m.positions[v + axis]!);
          }
        }
        stat.triangles += r.indexCount / 3;
        parts.set(r.part, stat);
      }
      return parts;
    };
    const a = gather(near), b = gather(mid), c = gather(far);
    expect(a.size).toBe(27);
    expect(a).toEqual(b);
    expect(c.size).toBe(a.size);
    let saved = 0;
    for (const [name, n] of a) {
      const f = c.get(name)!;
      expect(f.min).toEqual(n.min);
      expect(f.max).toEqual(n.max);
      expect(n.triangles).toBe(name.includes(".rail.") ? 36 : 24);
      expect(f.triangles).toBe(name.includes(".rail.") ? 24 : 16);
      saved += n.triangles - f.triangles;
    }
    expect(saved).toBe(240);
    expect(near.contact).toEqual(far.contact);
    expect(mid.contact).toEqual(far.contact);
    expect(far.tri).toBeLessThan(15000);
  });


  it("installs only the measured deck guard rails, seated yet clear at all catwalk mouths", () => {
    const l = surveyedLayout(), guards = l.guards ?? [];
    const near = buildStructure(l, 0), far = buildStructure(l, 2);
    expect(guards.map((g) => g.legs.map((leg) => leg.posts.length))).toEqual([[14, 14], [12, 12], [14], [14]]);
    expect(guards.map((g) => g.returns)).toEqual([
      ["raked", "raked"], ["raked", "raked"], ["upright", "raked"], ["upright", "raked"],
    ]);
    expect(l.ladders).toHaveLength(3); // no west ladder implied merely by its side guards
    expect(far.ports).toEqual(near.ports);
    expect(near.contact).toEqual(far.contact);
    const x = (v: number) => (v - surveyOrigin[0]) * metresPerUnit;
    const z = (v: number) => (v - surveyOrigin[2]) * metresPerUnit;
    const mouths = [
      [x(1728), z(-3624), 2], [x(2368), z(-2984), 0],
      [x(3752), z(-1728), 0], [x(3048), z(-1728), 0],
    ] as const;
    for (const g of guards) {
      expect(g.topCentre + g.railRadius).toBeCloseTo(0.55, 10);
      expect(g.uprightHeight).toBeCloseTo(0.425, 10);
      expect(g.uprightHeight - (g.topCentre - g.railRadius)).toBeCloseTo(0.025, 10);
      for (const leg of g.legs)
        for (const [u, v] of leg.posts) expect(hasDeck(l, u, v, g.deck), g.id).toBe(true);
    }
    const inspect = (draw: typeof near) => {
      const count = { rails: new Set<string>(), posts: new Set<string>(), tri: 0, max: -Infinity };
      for (const m of draw.meshes)
        for (const r of m.surfaces ?? []) {
          if (!r.part.startsWith("structure.guard.")) continue;
          (r.part.endsWith(".rail") ? count.rails : count.posts).add(r.part);
          count.tri += r.indexCount / 3;
          for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
            const v = 3 * m.indices[i]!, a = m.positions[v]!, h = m.positions[v + 1]!, b = m.positions[v + 2]!;
            count.max = Math.max(count.max, h);
            expect(h >= 3.2 - 1e-5).toBe(true); // the returns touch the floor instead of passing under it
            for (const [u, z, axis] of mouths) {
              const dx = Math.abs(a - u), dz = Math.abs(b - z);
              if ((axis === 0 ? dx : dz) <= 0.36 && (axis === 0 ? dz : dx) < 0.62)
                throw new Error("Guard geometry blocks original catwalk mouth: " + r.part);
            }
          }
        }
      return count;
    };
    const a = inspect(near), b = inspect(far);
    expect(a.rails.size).toBe(4);
    expect(b.rails).toEqual(a.rails);
    expect(a.posts.size).toBe(80);
    expect(b.posts.size).toBe(6);
    expect([...b.posts].every((id) => a.posts.has(id))).toBe(true);
    expect(a.max).toBeCloseTo(3.75, 5);
    expect(b.max).toBeCloseTo(3.75, 5);
    expect(b.tri).toBe(160);
    expect(far.tri).toBeLessThan(15000);
  });

  it("welds each west guard bend to a real, outward, Float32 fan", () => {
    const l = surveyedLayout(), n = buildStructure(l, 0), far = buildStructure(l, 2);
    const x = (u:number) => (u-surveyOrigin[0])*metresPerUnit;
    const z = (v:number) => (v-surveyOrigin[2])*metresPerUnit;
    const hingeX = x(3060), hingeY = (296-surveyOrigin[1])*metresPerUnit;
    const xBound = x(3072);
    for (const [name, cz] of [["straight-north",z(-1786)],["straight-south",z(-1670)]] as const) {
      let welded = 0, minimumArea = Infinity, localTests = 0;
      for (const m of n.meshes) for (const r of m.surfaces ?? []) {
        if (r.part !== "structure.guard.catwalk." + name + ".rail") continue;
        for (let i = r.firstIndex; i < r.firstIndex+r.indexCount; i+=3) {
          const [a,b,c] = [0,1,2].map(j=>3*m.indices[i+j]!) as [number,number,number];
          if (![a,b,c].every(j=>m.positions[j]!<=xBound && m.positions[j+1]!>=hingeY-0.025)) continue;
          const v = (p:number,q:number,k:number) => m.positions[q+k]! - m.positions[p+k]!;
          const ux=v(a,b,0), uy=v(a,b,1),uz=v(a,b,2), vx=v(a,c,0), vy=v(a,c,1), vz=v(a,c,2);
          const cross = [uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];
          const len = Math.hypot(...cross);
          minimumArea = Math.min(len/2,minimumArea);
          const dot = cross.reduce((s,x,k)=>s+x*(m.normals![a+k]!+m.normals![b+k]!+m.normals![c+k]!),0);
          expect(dot,"outward visible fan").toBeGreaterThan(0);
          const apex = [a,b,c].filter(j=>close(m.positions[j]!,hingeX)&&close(m.positions[j+1]!,hingeY)&&close(m.positions[j+2]!,cz));
          expect(apex.length).toBeLessThan(2);
          if (apex.length) welded++;
          localTests++;
        }
      }
      expect(localTests).toBeGreaterThan(50);
      expect(welded).toBeGreaterThanOrEqual(8);
      expect(minimumArea).toBeGreaterThan(0.00001);
    }
    expect(n.contact).toEqual(far.contact);
  });


  it("seats four surveyed bent light standards and welds all Far lens silhouettes", async () => {
    const l=surveyedLayout(), units=l.factoryLights ?? [], near=buildStructure(l,0), far=buildStructure(l,2);
    const x=(v:number)=>(v-surveyOrigin[0])*metresPerUnit, z=(v:number)=>(v-surveyOrigin[2])*metresPerUnit;
    const expected=[
      [2944,-2624,Math.PI/4],[2944,-2176,-Math.PI/4],[2496,-2176,-3*Math.PI/4],[2496,-2624,3*Math.PI/4],
    ] as const;
    expect(units).toHaveLength(4);
    expect(near.contact).toEqual(far.contact);
    expect(far.ports).toEqual(near.ports);
    for(const [i,p] of units.entries()){
      const [u,v,yaw]=expected[i]!, [c,s]=[Math.cos(yaw),Math.sin(yaw)];
      expect(p.at).toEqual([x(u),0,z(v)]);
      expect(p.yaw).toBeCloseTo(yaw,12);
      for(const a of [-0.34,0,0.34])for(const b of [-0.23,0,0.23]){
        const q=factoryLightPoint(p,[a,0,b]);
        expect(hasDeck(l,q[0],q[2],0),p.id+" physical foot receiver").toBe(true);
      }
      const rows=(built:typeof near)=>built.meshes.flatMap(m=>(m.surfaces??[]).flatMap(r=>r.part.startsWith(p.id+".")?[{m,r}]:[]));
      const closeStock=rows(near), distStock=rows(far);
      expect(closeStock.some(({r})=>r.part.endsWith(".lens.upper"))).toBe(true);
      expect(closeStock.some(({r})=>r.part.endsWith(".lens.lower"))).toBe(true);
      expect(distStock.reduce((n,{r})=>n+r.indexCount/3,0)).toBe(8);
      expect(distStock).toHaveLength(2);
      const vertices=({m,r}:typeof distStock[number])=>{
        const result=new Set<string>();
        for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j++){
          const k=3*m.indices[j]!;
          result.add([m.positions[k],m.positions[k+1],m.positions[k+2]].join(","));
        }
        return result;
      };
      const stem=vertices(distStock.find(({r})=>r.part.endsWith(".silhouette"))!);
      const lens=vertices(distStock.find(({r})=>r.part.endsWith(".lens.lower"))!);
      expect([...lens].filter(v=>stem.has(v))).toHaveLength(2);
      let highest=-Infinity,minV=Infinity,maxV=-Infinity,minU=Infinity,maxU=-Infinity;
      for(const {m,r} of closeStock) for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j++){
        const k=3*m.indices[j]!, x=m.positions[k]!-p.at[0], zz=m.positions[k+2]!-p.at[2];
        const hu=c*x-s*zz,hv=s*x+c*zz;
        minU=Math.min(hu,minU);maxU=Math.max(hu,maxU);minV=Math.min(hv,minV);maxV=Math.max(hv,maxV);
        highest=Math.max(highest,m.positions[k+1]!);
      }
      const limits=[-53.625,53.984375,-24.703125,24.703125,192.328125];
      for(const [k,v] of [minU,maxU,minV,maxV,highest].entries())
        expect(v,"Float32 source envelope to 0.05 mm").toBeCloseTo(limits[k]!*metresPerUnit,4);
      expect(near.mechanisms.controls.some(c=>c.outputs.some(p=>p.part.includes("factory-light")))).toBe(false);
    }
    expect(far.tri).toBeLessThan(15000);
    const contract=await structuralContract(l,near.meshes,near.contact,near.ports,0);
    expect(contract.construction.parts.filter(p=>p.type.endsWith(".light-standard-housing"))).toHaveLength(4);
  });

  it("selects two genuine local hangar lights deterministically without spending on every lens", () => {
    const l=surveyedLayout(), p=l.factoryLights!;
    const x=(v:number)=>(v-surveyOrigin[0])*metresPerUnit, z=(v:number)=>(v-surveyOrigin[2])*metresPerUnit;
    const center=[x(2720),1.35,z(-2400)] as const;
    const candidates=p.map(factoryPractical);
    for(const c of candidates){
      expect(c.beam).toBeDefined();
      const [dx,dy,dz]=c.beam!.direction;
      expect(Math.hypot(dx,dy,dz)).toBeCloseTo(1,12);
      expect(dy).toBeLessThan(-0.9);
      expect((center[0]-c.at[0])*dx+(center[2]-c.at[2])*dz).toBeGreaterThan(0);
      expect(c.at[1]).toBeLessThan(p[0]!.lowerLens[0][1]);
    }
    const a=buildStructure(l,0,center).lights, b=buildStructure(l,2,center).lights;
    expect(a).toHaveLength(2);
    expect(a).toEqual(b);
    expect(a.every(c=>c.id?.startsWith("structure.factory-light."))).toBe(true);
    expect(budgetLevelPracticals(center,[...candidates].reverse())).toEqual(budgetLevelPracticals(center,candidates));
    expect(budgetLevelPracticals([x(40),0,z(40)],candidates)).toHaveLength(0);
    const w=new Structure();
    factoryLightModule(w,{...p[0]!,id:"structure.factory-light.alternate",at:[2,1,3],yaw:0},0);
    expect(w.draws().some(d=>d.surfaces?.some(s=>s.part.endsWith(".lens.upper")))).toBe(true);
  });

  it("owns each of 20 full-height catwalk upright faces only once",()=>{
    const l=surveyedLayout(), posts=l.posts ?? [];
    const n=buildStructure(l,0), f=buildStructure(l,2);
    expect(n.contact).toEqual(f.contact);
    const all=n.meshes; let checked=0, exposedArea=0;
    for(const p of posts){
      const c=Math.cos(p.yaw), s=Math.sin(p.yaw);
      const [x,y,z]=p.at, lo=p.footRise, hi=p.deckUnderside-p.capThickness, vRadius=p.postDepth/2;
      const toLocal=(pos:Float32Array,i:number)=>{
        const a=pos[i]!-x,b=pos[i+2]!-z;
        return [c*a-s*b,pos[i+1]!-y,s*a+c*b] as const;
      };
      for(const part of [-1,1] as const)for(const side of [-1,1] as const){
        const u=(part*p.postSeparation+side*p.postWidth)/2;
        const id=p.id+".upright."+ (part<0?"a":"b");
        const claims:{id:string;area:number;normal:number}[]=[];
        for(const m of all)for(const r of m.surfaces??[])for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k+=3){
          const v=[0,1,2].map(j=>3*m.indices[k+j]!) as [number,number,number];
          const ps=v.map(i=>toLocal(m.positions,i));
          if(!ps.every(([a,h,b])=>close(a,u)&&h>=lo-1e-5&&h<=hi+1e-5&&Math.abs(b)<=vRadius+1e-5))continue;
          // Short perpendicular internal ties join the upright. The duplicate
          // wall owner, by contrast, spans the entire surveyed outer face.
          if(!close(Math.max(...ps.map(q=>q[1]))-Math.min(...ps.map(q=>q[1])),hi-lo))continue;
          const [A,B,C]=ps as [typeof ps[number],typeof ps[number],typeof ps[number]];
          const a=Math.abs((B[1]-A[1])*(C[2]-A[2])-(B[2]-A[2])*(C[1]-A[1]))/2;
          if(a<1e-8)continue;
          claims.push({id:r.part,area:a,normal:c*m.normals![v[0]]!-s*m.normals![v[0]+2]!});
        }
        expect(claims.map(q=>q.id)).toEqual([id,id]);
        expect(claims.every(q=>close(q.normal,side))).toBe(true);
        const a=claims.reduce((sum,q)=>sum+q.area,0);
        expect(a).toBeCloseTo((hi-lo)*p.postDepth,4);
        checked++;
        exposedArea+=a;
      }
    }
    expect(checked).toBe(20);
    expect(exposedArea).toBeCloseTo(20.8,4);
    const redundant=posts.flatMap(uprightFacadeOwners).map((o,i)=>({
      id:"structure.wall.redundant.s"+i, plane:o.plane, p:o.profile, paint:"bulkhead" as const, depth:0.12,
    }));
    expect(redundant).toHaveLength(20);
    expect(l.walls.every(w=>!posts.some(p=>ownsUprightWall(p,w.plane,w.p,w.depth)))).toBe(true);
    for(const o of posts)for(const q of uprightFacadeOwners(o)){
      expect(ownsUprightWall(o,q.plane,q.profile,.12)).toBe(true);
      expect(ownsUprightWall(o,q.plane,q.profile,o.postWidth+.001)).toBe(false);
    }
    const comparative=buildStructure({...l,walls:[...l.walls,...redundant]},2);
    expect(comparative.tri-f.tri).toBe(240);
    expect(f.tri).toBeLessThan(15_000);
  });



  it("joins three measured low approaches to one continuous west sill without closing the sky", () => {
    const l=surveyedLayout(), bay=l.westSills?.[0]!;
    expect(l.westSills).toHaveLength(1);
    expect(bay.approaches).toHaveLength(3);
    expect(bay.span).toBeCloseTo(14.4,12);
    const n=buildStructure(l,0), f=buildStructure(l,2), bare=buildStructure({...l,westSills:[]},2);
    const sx=(u:number)=>(u-surveyOrigin[0])*metresPerUnit;
    const sy=(u:number)=>(u-surveyOrigin[1])*metresPerUnit;
    const sz=(u:number)=>(u-surveyOrigin[2])*metresPerUnit;
    const zc=sz(-2360);
    expect(bay.at).toEqual([sx(1344),0,zc]);
    for(const z of [-2744,-2360,-1976])expect(hasDeck(l,sx(1344),sz(z),0)).toBe(true);
    type Q=[number,number,number];
    const faces=(draw:typeof n)=>{
      const result:{id:string;tri:[Q,Q,Q]}[]=[];
      for(const m of draw.meshes)for(const r of m.surfaces??[]){
        if(!r.part.startsWith(bay.id+"."))continue;
        for(let k=r.firstIndex;k<r.firstIndex+r.indexCount;k+=3){
          const tri=[0,1,2].map(j=>3*m.indices[k+j]!).map(i=>
            [m.positions[i]!,m.positions[i+1]!,m.positions[i+2]!] as Q) as [Q,Q,Q];
          result.push({id:r.part,tri});
        }
      }
      return result;
    };
    const triangles=faces(n);
    expect(triangles).toHaveLength(28);
    expect(faces(f)).toEqual(triangles);
    expect(f.ports).toEqual(bare.ports);
    expect(f.mechanisms).toEqual(bare.mechanisms);
    expect(f.tri-bare.tri).toBe(28);
    expect(f.tri).toBeLessThan(15000);
    expect(n.contact).toEqual(f.contact);
    expect(triangles.flatMap(({tri})=>tri).every(([x,y,z])=>x>=sx(1040)-1e-5
      &&x<=sx(1344)+1e-5&&y>=-1e-5&&y<=sy(136)+1e-5&&z>=sz(-2936)-1e-5&&z<=sz(-1784)+1e-5)).toBe(true);
    for(const part of ["bevel","tread","shelf","edging"]){
      const strip=triangles.filter(t=>t.id===bay.id+"."+part);
      expect(strip).toHaveLength(2);
      const z=strip.flatMap(({tri})=>tri.map(v=>v[2]));
      expect(Math.min(...z)).toBeCloseTo(sz(-2936),5);
      expect(Math.max(...z)).toBeCloseTo(sz(-1784),5);
    }
    const height=(x:number,z:number)=>{
      const h:number[]=[];
      for(const {tri:[a,b,c]} of triangles) {
        const [u,v,w]=b.map((n,i)=>n-a[i]!) as Q,[p,q,r]=c.map((n,i)=>n-a[i]!) as Q;
        const D=u*r-w*p;
        if(Math.abs(D)<1e-8)continue;
        const t=((x-a[0])*r-(z-a[2])*p)/D, f=(u*(z-a[2])-w*(x-a[0]))/D;
        if(t>=-1e-7&&f>=-1e-7&&t+f<=1+1e-7)h.push(a[1]+t*v+f*q);
      }
      return h;
    };
    const top=[[1208,76],[1192,100],[1180,112],[1160,136],[1048,136]] as const;
    const ramp=[[1320,18.5],[1232,57]] as const;
    const covered=(x:number,z:number,h:number)=>{
      const y=height(sx(x),sz(z));
      expect(y.length,"height at X"+x+"/Z"+z).toBeGreaterThan(0);
      expect(y.every(v=>close(v,sy(h)))).toBe(true);
    };
    for(const c of [-2744,-2360,-1976])for(const z of [c-56,c,c+56]){
      for(const [x,h] of [...ramp,...top])covered(x,z,h);
    }
    for(const z of [-2890,-2552,-2168,-1830]){
      for(const [x] of ramp)expect(height(sx(x),sz(z))).toHaveLength(0);
      for(const [x,h] of top)covered(x,z,h);
    }
    const panel=triangles.filter(t=>t.id.includes(".toe-panel."));
    expect(panel).toHaveLength(8);
    const actual=[...new Set(panel.map(p=>p.id))].map(id=>{
      const v=panel.filter(p=>p.id===id).flatMap(p=>p.tri);
      expect(v.every(q=>close(q[0],sx(1216))&&(close(q[1],0)||close(q[1],sy(64))))).toBe(true);
      return [Math.min(...v.map(q=>q[2])),Math.max(...v.map(q=>q[2]))] as const;
    }).sort(([a],[b])=>a-b);
    const gaps=[[-2936,-2840],[-2648,-2456],[-2264,-2072],[-1880,-1784]] as const;
    for(const [i,[a,b]] of gaps.entries()){
      expect(actual[i]![0]).toBeCloseTo(sz(a),5);
      expect(actual[i]![1]).toBeCloseTo(sz(b),5);
    }
    const receivingWall=l.walls.filter(w=>w.plane.axis===0&&w.plane.sign===1&&close(w.plane.at,sx(1176))
      &&w.p[0]<zc&&w.p[1]>zc);
    expect(receivingWall.some(w=>close(w.p[3],sy(136))&&close(w.p[5],sy(136)))).toBe(true);
    expect(receivingWall.every(w=>Math.max(w.p[3],w.p[5])<=sy(136)+1e-5||Math.min(w.p[2],w.p[4])>=sy(1344)-1e-5)).toBe(true);
    const cheeks=triangles.filter(t=>t.id.includes(".cheek."));
    expect(cheeks).toHaveLength(6);
    const endWalls=cheeks.map(t=>t.tri[0]![2]).sort((a,b)=>a-b);
    for(const [i,z] of [-2840,-2648,-2456,-2264,-2072,-1880].entries())expect(endWalls[i]).toBeCloseTo(sz(z),5);
  });

  it("reuses the continuous section at another azimuth and rejects overlapping approaches", () => {
    const p=surveyedLayout().westSills![0]!, w=new Structure();
    const q={...p,id:"structure.west-sill.reuse",at:[2,3,4] as const,yaw:Math.PI/2,
      span:5,approaches:[{at:0,span:1.8}]};
    westSillModule(w,q);
    const [u,h]=westSillStations(q).opening;
    expect(westSillPoint(q,[u,h,0]).every((v,i)=>close(v,[2,4.6,0.2][i]!))).toBe(true);
    expect(w.draws().reduce((n,m)=>n+m.indices.length/3,0)).toBe(16);
    expect(()=>westSillModule(new Structure(),{...q,bevelRun:0})).toThrow(/Invalid west sill/);
    expect(()=>westSillModule(new Structure(),{...q,approaches:[{at:0,span:1},{at:0.3,span:1}]})).toThrow(/Overlapping/);
  });


  it("restores the exact high U ledge and tongue at both elevations with one owner and an open middle", () => {
    const l=surveyedLayout(), roof=l.upperPerimeters?.[0]!;
    expect(l.upperPerimeters).toHaveLength(1);
    const near=buildStructure(l,0), far=buildStructure(l,2);
    const sx=(u:number)=>(u-surveyOrigin[0])*metresPerUnit;
    const sy=(u:number)=>(u-surveyOrigin[1])*metresPerUnit;
    const sz=(u:number)=>(u-surveyOrigin[2])*metresPerUnit;
    expect(roof.at).toEqual([sx(3264),sy(512),sz(1728)]);
    expect(roof.width).toBeCloseTo(35.2,10);
    expect(roof.depth).toBeCloseTo(16,10);
    expect(roof.at[1]+roof.rise).toBeCloseTo(7.1,10);
    const joined=l.walls.filter(w=>upperPerimeterJoins(roof,w.plane,w.p,w.depth)!==undefined);
    const bearings=joined.filter(w=>w.joins?.coveredTop);
    const above=joined.filter(w=>!w.joins?.coveredTop);
    expect(above).toHaveLength(20);
    expect(above.every(w=>w.joins?.coveredBottom&&close(w.p[2],sy(576))&&close(w.p[4],sy(576))
      &&Math.max(w.p[3],w.p[5])>sy(576))).toBe(true);
    for(const w of above)expect(upperPerimeterJoins(roof,w.plane,w.p,roof.width+roof.depth)).toBeUndefined();
    // This wall bottom straddles the genuine rear boundary when inset:
    // no portion of this cap is ceded by the full-footprint predicate.
    const edge={axis:2,at:sz(3007),sign:-1} as const;
    const straddle=[sx(2112),sx(2144),sy(576),sy(704),sy(576),sy(704)] as const;
    expect(upperPerimeterJoins(roof,edge,straddle,0.12)).toBeUndefined();
    expect(bearings).toHaveLength(6);
    expect(bearings.every(w=>w.joins?.coveredTop&&w.joins?.coveredBottom
      &&close(w.p[2],sy(512))&&close(w.p[4],sy(512))&&close(w.p[3],sy(576))&&close(w.p[5],sy(576)))).toBe(true);
    for(const w of bearings) {
      // Would extend beyond the one measured stock band: no cap is ceded.
      expect(upperPerimeterJoins(roof,w.plane,w.p,5)).toBeUndefined();
    }
    const ids=new Set(joined.map(w=>w.id));
    const oldLayout={...l,upperPerimeters:[],walls:l.walls.map(w=>ids.has(w.id)?{...w,joins:{}}:w)};
    const old=buildStructure(oldLayout,2);
    expect(old.tri-far.tri).toBe(48);
    expect(far.ports).toEqual(old.ports);
    expect(far.mechanisms).toEqual(old.mechanisms);
    expect(near.contact).toEqual(far.contact);
    expect(far.tri).toBeLessThan(15000);
    type XZ=readonly [number,number];
    const blocks=[[1856,1968,1728,2896],[4560,4672,1728,2896],[1856,4672,2896,3008],[3152,3376,2704,2896]] as const;
    const side=([x,y]:XZ,[a,b]:XZ,[c,d]:XZ)=>(a-x)*(d-y)-(b-y)*(c-x);
    const clipArea=(start:XZ[], x0:number,x1:number,z0:number,z1:number)=>{
      let g=start;
      for(const [axis,edge,sign] of [[0,x0,1],[0,x1,-1],[1,z0,1],[1,z1,-1]] as const){
        const out:XZ[]=[];
        for(let i=0;i<g.length;i++){
          const a=g[i]!, b=g[(i+1)%g.length]!, u=(a[axis]-edge)*sign, v=(b[axis]-edge)*sign;
          if(u>=0)out.push(a);
          if((u>=0)!==(v>=0)){const f=u/(u-v);out.push([a[0]+f*(b[0]-a[0]),a[1]+f*(b[1]-a[1])]);}
        }
        g=out;
      }
      return Math.abs(g.reduce((s,v,i)=>{const n=g[(i+1)%g.length]!;return s+v[0]*n[1]-v[1]*n[0];},0))*0.5;
    };
    for(const [y,sign] of [[sy(512),-1],[sy(576),1]] as const){
      const faces:XZ[][]=[], owners=new Set<string>();
      let area=0;
      for(const m of near.meshes)for(const r of m.surfaces??[])for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
        const v=[0,1,2].map(j=>3*m.indices[i+j]!);
        if(!v.every(k=>close(m.positions[k+1]!,y)))continue;
        const T=v.map(k=>[m.positions[k]!,m.positions[k+2]!] as const);
        const intersection=blocks.reduce((s,[a,b,c,d])=>s+clipArea(T,sx(a),sx(b),sz(c),sz(d)),0);
        if(intersection<1e-5)continue;
        expect(r.part.startsWith(roof.id+"."),
          "Unexpected cap overlap "+r.part+" at Y="+y+" over "+intersection+" m²").toBe(true);
        expect(m.normals?.[v[0]!+1]).toBeCloseTo(sign,6);
        area+=intersection;
        faces.push(T);owners.add(r.part);
      }
      expect(faces).toHaveLength(8);
      expect(owners.size).toBe(4);
      expect(area).toBeCloseTo(620032*metresPerUnit**2,3);
      let filled=0;
      for(let x=1848;x<4681;x+=16)for(let z=1720;z<3018;z+=16){
        const p=[sx(x),sz(z)] as const;
        const found=faces.some(t=>{
          const a=t.map((v,i)=>side(v,t[(i+1)%3]!,p));
          return a.every(t=>t>=-1e-8)||a.every(t=>t<=1e-8);
        });
        const original=blocks.some(([a,b,c,d])=>x>=a&&x<=b&&z>=c&&z<=d);
        if(found!==original)throw Error("Upper ledge coverage mismatch "+x+","+z);
        if(found)filled++;
      }
      expect(filled).toBe(2422);
    }
    // Independent control: restored old wall meshes expose twenty conflicting
    // downward caps at the *top* of the plate. Their untouched vertical faces
    // reproduce the exact attachments to the new cap, not an adjacent gap.
    const aboveIds=new Set(above.map(w=>w.id));
    const stockFaces=(stock:typeof far)=>{
      const vertical:string[]=[], lower:{id:string; area:number; yNormal:number}[]=[];
      for(const m of stock.meshes)for(const r of m.surfaces??[]) {
        if(!aboveIds.has(r.part))continue;
        for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
          const a=[0,1,2].map(j=>3*m.indices[i+j]!);
          const pts=a.map(k=>[m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!] as const);
          if(!close(pts[0]![1],pts[1]![1])||!close(pts[1]![1],pts[2]![1])){
            vertical.push(r.part+" "+pts.flat().join(","));continue;
          }
          if(!pts.every(v=>close(v[1],sy(576))))continue;
          const T=pts.map(([x,,z])=>[x,z] as const);
          const area=blocks.reduce((s,[a,b,c,d])=>s+clipArea(T,sx(a),sx(b),sz(c),sz(d)),0);
          lower.push({id:r.part,area,yNormal:m.normals?.[a[0]!+1]??0});
        }
      }
      return {vertical:vertical.sort(),lower};
    };
    const original=stockFaces(old), authored=stockFaces(far);
    expect(new Set(original.lower.map(v=>v.id)).size).toBe(20);
    expect(original.lower).toHaveLength(40);
    expect(original.lower.every(v=>v.area>0.0239&&v.yNormal < -0.999999)).toBe(true);
    expect(original.lower.reduce((s,v)=>s+v.area*v.yNormal,0)).toBeCloseTo(-0.96,4);
    expect(authored.lower).toHaveLength(0);
    expect(authored.vertical.length).toBeGreaterThan(80);
    expect(authored.vertical).toEqual(original.vertical);
  });

  it("reuses passive upper stock with independent azimuth, rise and offset", () => {
    const o=surveyedLayout().upperPerimeters![0]!, w=new Structure();
    const q={...o,id:"structure.upper-perimeter.reuse",at:[2,3,4] as const,
      yaw:Math.PI/2,width:7,depth:3.5,side:0.6,rear:0.6,rise:0.45,tongue:{offset:0.6,width:1.2,projection:0.9}};
    upperPerimeterModule(w,q);
    expect(upperPerimeterPoint(q,[3.5,0.45,3.5]).every((a,i)=>close(a,[5.5,3.45,0.5][i]!))).toBe(true);
    expect(w.draws().reduce((s,m)=>s+m.indices.length/3,0)).toBe(16);
    expect(()=>upperPerimeterModule(new Structure(),{...q,tongue:{offset:3,width:2,projection:1}})).toThrow(/Invalid passive perimeter/);
  });


  it("restores the exact recessed hangar floor and all eight continuous inward bearings without closing its upper gap", () => {
    const l=surveyedLayout(), q=l.recesses?.[0]!;
    expect(l.recesses).toHaveLength(1);
    const sx=(u:number)=>(u-surveyOrigin[0])*metresPerUnit;
    const sy=(u:number)=>(u-surveyOrigin[1])*metresPerUnit;
    const sz=(u:number)=>(u-surveyOrigin[2])*metresPerUnit;
    expect(q.at).toEqual([sx(3680),sy(-512),sz(320)]);
    expect(q.at[1]+q.rise).toBeCloseTo(-0.4,8);
    expect(q.liningDepth).toBeCloseTo(0.12,8);
    const near=buildStructure(l,0),far=buildStructure(l,2);
    const oldWalls=[
      [0,1,3456,128,512], [0,-1,3904,128,512],
      [2,1,0,3584,3776], [2,-1,640,3584,3776],
    ].map(([axis,sign,plane,a,b],i)=>{
      const along=axis===0?sz:sx, orth=axis===0?sx:sz;
      return {id:"structure.wall.previous-recess."+i,paint:"bulkhead" as const,depth:0.12,
        p:[along(a!),along(b!),sy(-512),sy(-24),sy(-512),sy(-24)] as const,
        plane:{axis:axis as 0|2,sign:sign as 1|-1,at:orth(plane!)}};
    });
    for(const e of oldWalls) {
      expect(ownsRecessWall(q,e.plane,e.p,e.depth)).toBe(true);
      expect(ownsRecessWall(q,{...e.plane,sign:e.plane.sign===1?-1:1},e.p,e.depth)).toBe(false);
      expect(ownsRecessWall(q,e.plane,[e.p[0],e.p[1]-.02,e.p[2],e.p[3],e.p[4],e.p[5]],e.depth)).toBe(false);
      expect(ownsRecessWall(q,e.plane,e.p,2*e.depth)).toBe(false);
    }
    expect(l.walls.some(e=>ownsRecessWall(q,e.plane,e.p,e.depth))).toBe(false);
    const old=buildStructure({...l,recesses:[],walls:[...l.walls,...oldWalls]},2);
    expect(far.tri-old.tri).toBe(24);
    expect(far.tri).toBeLessThan(15000);
    expect(near.contact).toEqual(far.contact);
    expect(far.ports).toEqual(old.ports);
    expect(far.mechanisms).toEqual(old.mechanisms);

    type P=readonly [number, number, number];
    const raw=([x,y,z]:P):P=>[Math.round(x/metresPerUnit+surveyOrigin[0]),
      Math.round(y/metresPerUnit+surveyOrigin[1]),Math.round(z/metresPerUnit+surveyOrigin[2])];
    const triangles=(subject:typeof far)=>{
      const out:{id:string;p:P[];n:P}[]=[];
      for(const m of subject.meshes)for(const r of m.surfaces??[]) {
        for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
          const v=[0,1,2].map(j=>3*m.indices[i+j]!);
          const p=v.map(t=>[m.positions[t]!,m.positions[t+1]!,m.positions[t+2]!] as const);
          out.push({id:r.part,p,n:[m.normals?.[v[0]!]??0,m.normals?.[v[0]!+1]??0,m.normals?.[v[0]!+2]??0]});
        }
      }
      return out;
    };
    const area=([a,b,c]:P[])=>{
      const u=b!.map((v,i)=>v-a![i]!),v=c!.map((v,i)=>v-a![i]!);
      return Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)/2;
    };
    const expected=[[3584,0],[3776,0],[3904,128],[3904,512],[3776,640],[3584,640],[3456,512],[3456,128]] as const;
    for(const built of [near,far]) {
      const tris=triangles(built), shell=tris.filter(t=>t.id.startsWith(q.id+"."));
      expect(shell).toHaveLength(72);
      const base=shell.filter(t=>t.id.endsWith(".floor")&&t.p.every(v=>close(v[1],sy(-512))));
      expect(base).toHaveLength(2);
      expect(base.every(t=>t.n[1]>0.999999)).toBe(true);
      expect(base.reduce((n,t)=>n+area(t.p),0)).toBeCloseTo(50.4,4);
      expect([...new Set(base.flatMap(t=>t.p.map(v=>raw(v).join(","))))].sort()).toEqual(
        ["3440,-512,-16","3440,-512,656","3920,-512,-16","3920,-512,656"].sort());
      const walls=shell.filter(t=>t.id.endsWith(".lining"));
      expect(walls).toHaveLength(16);
      expect(walls.reduce((n,t)=>n+area(t.p),0)).toBeCloseTo((2*4.8+2*2.4+4*1.6*Math.SQRT2)*6.1,3);
      for(const [i,[x,z]] of expected.entries()){
        const [a,b]=expected[(i+1)%8]!, dx=a-x,dz=b-z,len=Math.hypot(dx,dz);
        const stock=walls.filter(t=>t.id===q.id+".side."+i+".lining");
        expect(stock).toHaveLength(2);
        expect([...new Set(stock.flatMap(t=>t.p.map(v=>raw(v).join(","))))].sort()).toEqual(
          [[x,-512,z],[x,-24,z],[a,-512,b],[a,-24,b]].map(v=>v.join(",")).sort());
        expect(stock.every(t=>close(t.n[0],-dz/len)&&close(t.n[1],0)&&close(t.n[2],dx/len))).toBe(true);
        // A second full axial cap or partial wall face in the same rectangle
        // would count here. Shared line-only edges do not meet the plane test.
        if(!dx||!dz){
          const axis=dx===0?0:2, other=axis===0?2:0;
          const plane=axis===0?x:z, ends=axis===0?[z,b]:[x,a];
          const min=Math.min(...ends),max=Math.max(...ends);
          const dup=tris.filter(t=>t.p.map(raw).every(v=>v[axis]===plane)
            &&t.p.map(raw).every(v=>v[1]>=-512&&v[1]<=-24&&v[other]>=min&&v[other]<=max)
            &&(axis===0?t.n[0]*-dz/len:t.n[2]*dx/len)>0.99999);
          expect(dup.map(t=>t.id)).toEqual(stock.map(t=>t.id));
        }
      }
      expect(shell.filter(t=>t.id.endsWith(".rim"))).toHaveLength(0);
      const upper=shell.filter(t=>t.id.endsWith(".upper-liner"));
      expect(upper).toHaveLength(16);
      expect(upper.every(t=>t.p.every(v=>v[1]>=sy(-24)-1e-5&&v[1]<=1e-5)&&close(t.n[1],0))).toBe(true);
      expect(shell.every(t=>t.p.every(v=>v[1]<=1e-5))).toBe(true);
    }
    // Original Y8 main deck touches the rectangle but does not bridge it.
    for (const x of [3472,3680,3888]) for (const z of [24,320,620])
      expect(hasDeck(l,sx(x),sz(z),0)).toBe(false);
    for (const [x,z] of [[3424,320],[3936,320],[3680,-32],[3680,672]])
      expect(hasDeck(l,sx(x!),sz(z!),0)).toBe(true);
  });

  it("reuses the chamfer well at another angle and validates backing without filling its entrance", () => {
    const original=surveyedLayout().recesses![0]!, w=new Structure();
    const q={...original,id:"structure.recess.reuse",at:[4,-3,1] as const,yaw:Math.PI/2,
      width:5,length:7,corner:1.2,rise:2.8,liningDepth:0.18,floorFlange:0.25,collar:undefined};
    const point=recessPoint(q,[1.3,2.8,-3.5]);
    expect(point.every((v,i)=>close(v,[0.5,-0.2,-0.3][i]!))).toBe(true);
    recessModule(w,q);
    const surfaces=w.draws().flatMap(m=>(m.surfaces??[]).filter(r=>r.part.includes(".rim")));
    expect(surfaces).toHaveLength(8);
    expect(w.draws().reduce((n,m)=>n+m.indices.length/3,0)).toBe(60);
    expect(()=>recessModule(new Structure(),{...q,floorFlange:0.12})).toThrow(/Invalid chamfered recess/);
    expect(()=>recessModule(new Structure(),{...q,corner:2.6})).toThrow(/Invalid chamfered recess/);
  });


  it("seats the actual level-height collar on the deck with one owner and preserves the octagonal opening", () => {
    const l=surveyedLayout(), q=l.recesses![0]!, v=buildStructure(l,2);
    const sx=(u:number)=>(u-surveyOrigin[0])*metresPerUnit;
    const sz=(u:number)=>(u-surveyOrigin[2])*metresPerUnit;
    expect(q.collar?.rise).toBeCloseTo(0.4,9);
    const old=buildStructure({...l,recesses:[{...q,collar:undefined}]},2);
    expect(v.tri-old.tri).toBe(12);
    expect(v.ports).toEqual(old.ports);
    expect(v.mechanisms).toEqual(old.mechanisms);

    type P=readonly [number,number];
    const areaOf=(f:P[])=>Math.abs(f.reduce((s,[x,z],i)=>{
      const [u,w]=f[(i+1)%f.length]!;
      return s+x*w-z*u;
    },0))/2;
    const clip=(face:P[])=>{
      let poly=face;
      for(const [axis,edge,sign] of [[0,sx(3440),1],[0,sx(3920),-1],[1,sz(-16),1],[1,sz(656),-1]] as const){
        const cut:P[]=[];
        for(const [i,a] of poly.entries()){
          const b=poly[(i+1)%poly.length]!, u=(a[axis]-edge)*sign, v=(b[axis]-edge)*sign;
          if(u>=0)cut.push(a);
          if((u>=0)!==(v>=0)){const k=u/(u-v);cut.push([a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])]);}
        }
        poly=cut;
      }
      return poly;
    };
    const collars:P[][]=[];
    let total=0;
    const stem=q.id+".side.", joins=new Map<string,Set<string>>();
    for(const m of v.meshes)for(const r of m.surfaces??[])for(let j=r.firstIndex;j<r.firstIndex+r.indexCount;j+=3){
      const idx=[0,1,2].map(i=>3*m.indices[j+i]!);
      if(r.part.startsWith(stem)&&(r.part.endsWith(".lining")||r.part.endsWith(".upper-liner"))) {
        const at=joins.get(r.part)??new Set<string>();
        for(const i of idx)if(close(m.positions[i+1]!,-0.4))
          at.add([m.positions[i]!,m.positions[i+1]!,m.positions[i+2]!].join(","));
        joins.set(r.part,at);
      }
      if(!idx.every(i=>close(m.positions[i+1]!,0)))continue;
      const t=idx.map(i=>[m.positions[i]!,m.positions[i+2]!] as const);
      const a=areaOf(clip(t));if(a<=1e-5)continue;
      expect(r.part.startsWith(q.id+".collar."),"Nonexclusive top collar: "+r.part).toBe(true);
      expect(m.normals?.[idx[0]!+1]).toBeCloseTo(1,6);
      total+=a;collars.push(t);
    }
    expect(collars).toHaveLength(12);
    expect(total).toBeCloseTo(10.72,4);
    for(let i=0;i<8;i++){
      const a=joins.get(stem+i+".lining"), b=joins.get(stem+i+".upper-liner");
      expect(a?.size).toBe(2);
      expect(b).toEqual(a);
    }
    const edge=([x,z]:P,[u,v]:P,[a,b]:P)=>(u-x)*(b-z)-(v-z)*(a-x);
    for(let x=3448;x<3920;x+=16)for(let z=-8;z<656;z+=16){
      const point=[sx(x),sz(z)] as const;
      const visible=collars.some(f=>{
        const a=f.map((u,i)=>edge(u,f[(i+1)%3]!,point));
        return a.every(v=>v>=-1e-7)||a.every(v=>v<=1e-7);
      });
      // Derived solely from the raw signed source opening, not the module.
      const inHole=x>3456&&x<3904&&z>0&&z<640&&x-3456+z>128&&3904-x+z>128
        &&x-3456+640-z>128&&3904-x+640-z>128;
      if(visible===inHole)throw Error("Source collar coverage mismatch at "+x+","+z);
    }
  });


  it("restores the exact open high-bay U underside with one owner and measured mitered ceiling ties", () => {
    const l=surveyedLayout(), q=l.highSoffits?.[0]!;
    expect(l.highSoffits).toHaveLength(1);
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit;
    const sy=(y:number)=>(y-surveyOrigin[1])*metresPerUnit;
    const sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    const near=buildStructure(l,0),far=buildStructure(l,2);
    const old=buildStructure({...l,highSoffits:[]},2);
    expect(q.at).toEqual([sx(3264),sy(1216),sz(-576)]);
    expect(far.tri-old.tri).toBe(18);
    expect(far.tri).toBeLessThan(15000);
    expect(near.contact).toEqual(far.contact);
    expect(far.ports).toEqual(old.ports);
    expect(far.mechanisms).toEqual(old.mechanisms);

    type V=readonly [number,number,number];
    type XZ=readonly [number,number];
    const subject=(s:typeof near)=>{
      const out:{part:string; v:V[]; n:V}[]=[];
      for(const m of s.meshes)for(const r of m.surfaces??[])for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
        const a=[0,1,2].map(j=>m.indices[i+j]!*3);
        if(!a.every(k=>m.positions[k+1]!>=sy(1216)-1e-5))continue;
        const v=a.map(k=>[m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!] as const);
        out.push({part:r.part,v,n:[m.normals?.[a[0]!]??0,m.normals?.[a[0]!+1]??0,m.normals?.[a[0]!+2]??0]});
      }
      return out;
    };
    const a=subject(near),b=subject(far), prior=subject(old);
    const parts=b.filter(t=>t.part.startsWith(q.id+"."));
    expect(parts).toHaveLength(18);
    expect(a.filter(t=>t.part.startsWith(q.id+"."))).toEqual(parts);
    const mag=([p,q,r]:V[])=> {
      const u=q!.map((v,i)=>v-p![i]!), v=r!.map((v,i)=>v-p![i]!);
      return Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)/2;
    };
    const band=parts.filter(t=>t.part.includes(".plate."));
    const bevel=parts.filter(t=>t.part.includes(".bevel."));
    const mount=parts.filter(t=>t.part.includes(".mount."));
    expect([band.length,bevel.length,mount.length]).toEqual([6,6,6]);
    const down=[69.12,(2*387072+454656)*metresPerUnit**2*Math.SQRT2,60.16];
    for(const [i,t] of [band,bevel,mount].entries())
      expect(t.reduce((n,f)=>n+mag(f.v),0)).toBeCloseTo(down[i]!,3);
    expect(band.every(t=>close(t.n[1],-1))).toBe(true);
    expect(bevel.every(t=>close(t.n[1],-Math.SQRT1_2)&&t.v.every(v=>close(v[1],sy(1216))||close(v[1],sy(1408))))).toBe(true);
    expect(mount.every(t=>close(t.n[1],0)&&t.v.every(v=>close(v[1],sy(1408))||close(v[1],sy(1472))))).toBe(true);
    const seam=(t:typeof parts,edge:string,y:number)=>new Set(t.filter(f=>f.part.endsWith("."+edge))
      .flatMap(f=>f.v.filter(v=>close(v[1],sy(y))).map(v=>v.join(","))));
    for(const edge of ["west","east","rear"]){
      const low=seam(bevel,edge,1216), top=seam(bevel,edge,1408);
      expect(low.size).toBe(2);expect(top.size).toBe(2);
      expect([...low].every(k=>seam(band,edge,1216).has(k))).toBe(true);
      expect(seam(mount,edge,1408)).toEqual(top);
    }

    const specimen=[[1920,1984,-576,1600],[4544,4608,-576,1600],[1984,4544,-576,-512]] as const;
    const areaOf=(p:XZ[])=>Math.abs(p.reduce((n,a,i)=>{const z=p[(i+1)%p.length]!;return n+a[0]*z[1]-a[1]*z[0];},0))/2;
    const clip=(p:XZ[],a:number,b:number,c:number,d:number)=>{
      let g=p;
      for(const [axis,x,sign] of [[0,a,1],[0,b,-1],[1,c,1],[1,d,-1]] as const){
        const h:XZ[]=[];
        for(const [i,p] of g.entries()){
          const q=g[(i+1)%g.length]!,u=(p[axis]-x)*sign,v=(q[axis]-x)*sign;
          if(u>=0)h.push(p);
          if((u>=0)!==(v>=0)){const k=u/(u-v);h.push([p[0]+k*(q[0]-p[0]),p[1]+k*(q[1]-p[1])]);}
        }
        g=h;
      }
      return areaOf(g);
    };
    const seen=new Set<string>();
    for(const t of b)if(t.v.every(v=>close(v[1],sy(1216)))){
      const hit=specimen.reduce((sum,[a,b,c,d])=>sum+clip(t.v.map(([x,,z])=>[x,z]),sx(a),sx(b),sz(c),sz(d)),0);
      if(hit<=1e-5)continue;
      expect(t.part.startsWith(q.id+".plate."),"Nonexclusive 1216 soffit: "+t.part).toBe(true);
      seen.add(t.part);
    }
    expect(seen.size).toBe(3);

    const height=(f:V[],[x,z]:XZ)=>{
      const [a,b,c]=f as [V,V,V],u=b[0]-a[0],v=b[2]-a[2],s=c[0]-a[0],t=c[2]-a[2],k=u*t-v*s;
      if(Math.abs(k)<1e-8)return null;
      const r=((x-a[0])*t-(z-a[2])*s)/k, q=(u*(z-a[2])-v*(x-a[0]))/k;
      if(r< -1e-7||q< -1e-7||r+q>1+1e-7)return null;
      return a[1]+r*(b[1]-a[1])+q*(c[1]-a[1]);
    };
    for(let x=1928;x<4608;x+=16)for(let z=-568;z<1600;z+=16){
      const p=[sx(x),sz(z)] as const;
      const covered=band.some(t=>height(t.v,p)!==null);
      const source=specimen.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d);
      if(covered!==source)throw Error("Raw Y1216 soffit footprint "+x+","+z);
    }
    const first=(r:typeof a,x:number,z:number)=>Math.min(...r.flatMap(t=>height(t.v,[sx(x),sz(z)])??[]));
    for(const [x,z,raw] of [[1952,920,1216],[4576,920,1216],[3264,-544,1216],
      [2064,916,1296],[4464,916,1296],[3264,-420,1308],[3264,1500,1472]]){
      expect(first(a,x!,z!)).toBeCloseTo(sy(raw!),4);
      expect(first(b,x!,z!)).toBeCloseTo(sy(raw!),4);
      expect(first(prior,x!,z!)).toBeCloseTo(sy(1472),4);
    }
    // Existing axial support takes the outer low edge under the original
    // roof; newly authored mounts join that existing roof, not a new slab.
    const seats=[[0,1920,1,-576,1600],[0,4608,-1,-576,1600],[2,-576,1,1920,4608]];
    for(const [axis,n,sign,lo,hi] of seats)for(let i=0;i<9;i++){
      const along=(axis===0?sz:sx)(lo!+(hi!-lo!)*(i+0.5)/9), plane=(axis===0?sx:sz)(n!);
      expect(l.walls.some(w=>w.plane.axis===axis&&w.plane.sign===sign&&close(w.plane.at,plane)
        &&along>w.p[0]&&along<w.p[1]&&Math.max(w.p[2],w.p[4])<sy(1216)
        &&Math.min(w.p[3],w.p[5])>=sy(1472)-1e-8)).toBe(true);
    }
    for(const t of mount)for(const [x,y,z] of t.v.filter(v=>close(v[1],sy(1472)))) {
      expect(prior.some(t=>t.n[1]< -0.9999&&close(height(t.v,[x,z])??-100,y))).toBe(true);
    }
  });

  it("reuses a smaller high soffit at another azimuth without tying its open ends", () => {
    const q={...surveyedLayout().highSoffits![0]!,id:"structure.high-soffit.reuse",
      at:[3,4,5] as const,yaw:Math.PI/2,width:9,depth:7,band:.5,
      bevelRun:1.25,bevelRise:1.25,mountRise:.25};
    const p=highSoffitPoint(q,[0,1.5,1.75]);
    expect(p.every((v,i)=>close(v,[4.75,5.50,5][i]!))).toBe(true);
    const s=new Structure();highSoffitModule(s,q);
    expect(s.draws().reduce((n,m)=>n+m.indices.length/3,0)).toBe(18);
    expect(s.draws().flatMap(m=>m.surfaces??[]).map(r=>r.part).some(p=>p.includes(".cap."))).toBe(false);
    expect(()=>highSoffitModule(new Structure(),{...q,bevelRun:4})).toThrow(/Invalid high soffit ring/);
  });


  it("keeps the three surveyed soffit finish families procedural and geometry-invariant", () => {
    // The historical three finish batches deliberately exclude later rooms.
    const l={...surveyedLayout(),observationBays:[]}, q=l.highSoffits![0]!;
    const prior={...l,highSoffits:[{...q,underside:"bulkhead",returnFinish:"frame",mountFinish:"frame"} as const]};
    const byPart=(built:ReturnType<typeof buildStructure>)=>{
      const slots=new Map<string,{positions:number[]; normals:number[]}>();
      for(const m of built.meshes)for(const r of m.surfaces??[]){
        if(!r.part.startsWith(q.id+"."))continue;
        const a={positions:[] as number[],normals:[] as number[]};
        for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++){
          const k=m.indices[i]!*3;
          a.positions.push(...m.positions.slice(k,k+3));
          a.normals.push(...m.normals!.slice(k,k+3));
        }
        expect(slots.has(r.part)).toBe(false);slots.set(r.part,a);
      }
      return [...slots].sort((a,b)=>a[0].localeCompare(b[0]));
    };
    const source=[
      [".plate.","soffit-plate",[77.14,81.12,90.75]],
      [".bevel.","soffit-return",[50.81,53.33,59.28]],
      [".mount.","soffit-mount",[67.96,72.48,82.91]],
    ] as const;
    for(const lod of [0,1,2] as const){
      const before=buildStructure(prior,lod), after=buildStructure(l,lod);
      expect(after.tri).toBe(before.tri);
      expect(after.contact).toEqual(before.contact);
      expect(after.ports).toEqual(before.ports);
      expect(after.mechanisms).toEqual(before.mechanisms);
      expect(after.lights).toEqual(before.lights);
      expect(byPart(after)).toEqual(byPart(before));
      // Compare the original three strips with the actual pre-shoulder layout.
      // Only the ten rib ends ceded to the new mount regain their backing caps.
      const shoulder=l.hangarShoulders![0]!;
      const original=buildStructure({...l,hangarShoulders:[],walls:l.walls.map(w=>
        hangarShoulderJoins(shoulder,w.plane,w.p,w.depth)?{...w,joins:{}}:w)},lod);
      expect(byPart(after)).toEqual(byPart(original));
      const luma:number[]=[];
      for(const [role,paint,mean] of source){
        const draws=after.meshes.filter(m=>m.material==="star-wars:mb2-structure-"+paint);
        expect(draws).toHaveLength(1);
        const d=draws[0]!, surfaces=d.surfaces??[];
        // Each matte finish stays in one draw. Require *only* the two
        // known trios, in their original order, with no shifted face ranges.
        const isolated=[
          [original,q.id,["west","east","rear"]],
          [before,shoulder.id,["south","east","north"]],
        ] as const;
        expect(surfaces).toHaveLength(6);
        expect(d.indices.length).toBe(36);
        expect(d.positions.length).toBe(108);
        expect(d.normals?.length).toBe(108);
        for (const [group,[built,owner,sides]] of isolated.entries()) {
          const single=built.meshes.filter(m=>m.material===d.material);
          expect(single).toHaveLength(1);
          const src=single[0]!, offset=18*group;
          expect(src.surfaces?.map(r=>r.part)).toEqual(sides.map(side=>owner+role+side));
          expect(src.indices.length).toBe(18);
          expect(surfaces.slice(3*group,3*group+3)).toEqual(
            src.surfaces!.map((r,i)=>({...r,firstIndex:offset+6*i,indexCount:6})));
          expect(Array.from(d.indices.slice(offset,offset+18))).toEqual(Array.from(src.indices,i=>i+offset));
          // Byte comparison catches even a sign flip on zero-valued normals.
          for(const field of ["positions","normals"] as const) {
            const packed=d[field]!.slice(offset*3,(offset+18)*3);
            const reference=src[field]!.slice();
            expect(new Uint8Array(packed.buffer)).toEqual(new Uint8Array(reference.buffer));
          }
        }
        expect(d.metallic).toBe(0);
        expect(d.roughness).toBeGreaterThanOrEqual(0.94);
        expect(d.roughness).toBeLessThanOrEqual(1);
        expect(d.stock).toBeDefined();
        expect(d.surfaceMap).toBeUndefined();
        expect(d.flow).toBeUndefined();
        expect(d.colors).toBeUndefined();
        expect(d.unlit).toBeUndefined();
        expect(d.emission??0).toBe(0);
        for(const [i,c] of d.color.entries())expect(Math.abs(c-mean[i]!/255)).toBeLessThan(.003);
        luma.push(d.color[0]*.2126+d.color[1]*.7152+d.color[2]*.0722);
      }
      expect(luma[1]!/luma[0]!).toBeGreaterThan(0.60);
      expect(luma[1]!/luma[0]!).toBeLessThan(0.68);
      expect(luma[2]!/luma[0]!).toBeGreaterThan(0.86);
      expect(luma[2]!/luma[0]!).toBeLessThan(0.93);
    }
  });


  it("seats all four original service corners at twelve exclusive signed faces with original floor and wall support", () => {
    const l=surveyedLayout(), c=l.serviceCorners!;
    expect(c).toHaveLength(4);
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit, sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    const y0=0,y1=8.7, old=buildStructure({...l,serviceCorners:[]},2);
    const near=buildStructure(l,0), mid=buildStructure(l,1), far=buildStructure(l,2);
    expect(far.tri-old.tri).toBe(24);
    expect(far.tri).toBeLessThan(15000);
    expect(far.contact.length-old.contact.length).toBe(24*9);
    expect(near.contact).toEqual(far.contact);
    expect(mid.contact).toEqual(far.contact);
    expect(far.ports).toEqual(old.ports);
    expect(far.mechanisms).toEqual(old.mechanisms);
    expect(far.lights).toEqual(old.lights);

    type XZ=readonly [number,number];
    type V=readonly [number,number,number];
    const source=[
      [[1024,-5776],[1056,-5776],[1280,-6000],[1280,-6032]],
      [[1960,-6032],[1960,-6000],[2184,-5776],[2216,-5776]],
      [[2216,-4424],[2184,-4424],[1960,-4200],[1960,-4168]],
      [[1280,-4168],[1280,-4200],[1056,-4424],[1024,-4424]],
    ] as const;
    const parts=(s:typeof far)=>{
      const g:{part:string;n:V;v:V[]}[]=[];
      for(const m of s.meshes)for(const r of m.surfaces??[])for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
        const t=[0,1,2].map(j=>3*m.indices[i+j]!);
        g.push({part:r.part,n:[m.normals![t[0]!]!,m.normals![t[0]!+1]!,m.normals![t[0]!+2]!],
          v:t.map(k=>[m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!] as const)});
      }
      return g;
    };
    const all=[parts(near),parts(mid),parts(far)];
    const cornerOnly=(items:ReturnType<typeof parts>)=>items.filter(t=>t.part.startsWith("structure.service-corner."));
    const fresh=cornerOnly(all[2]!);
    expect(fresh).toHaveLength(24);
    expect(cornerOnly(all[0]!)).toEqual(fresh);
    expect(cornerOnly(all[1]!)).toEqual(fresh);
    // Exact projected overlap against each independent source segment. An
    // edge touch at a wall or at another face is not a second owner.
    const clipped=(p:XZ[],w:number)=>{
      let g=p;
      for(const [axis,r,sign] of [[0,0,1],[0,w,-1],[1,y0,1],[1,y1,-1]] as const){
        const b:XZ[]=[];
        for(const [i,a] of g.entries()){
          const q=g[(i+1)%g.length]!,e=(a[axis]-r)*sign,f=(q[axis]-r)*sign;
          if(e>=0)b.push(a);
          if((e>=0)!==(f>=0)){const t=e/(e-f);b.push([a[0]+t*(q[0]-a[0]),a[1]+t*(q[1]-a[1])]);}
        }
        g=b;
      }
      return Math.abs(g.reduce((s,[u,v],i)=>{const [a,b]=g[(i+1)%g.length]!;return s+u*b-v*a;},0))/2;
    };
    for(const [i,stations] of source.entries()){
      const corners=c[i]!;
      const ids=["return-u","bevel","return-v"] as const;
      for(const [j,id] of ids.entries()){
        const [ax,az]=stations[j]!, [bx,bz]=stations[j+1]!;
        const x=sx(ax),z=sz(az),u=sx(bx)-x,v=sz(bz)-z,len=Math.hypot(u,v);
        const ux=u/len, uz=v/len, nx=-uz,nz=ux;
        const owner=corners.id+"."+id, intersect=(tris:ReturnType<typeof parts>)=>tris
          .filter(t=>t.v.every(([a,,b])=>close((a-x)*nx+(b-z)*nz,0)))
          .map(t=>({...t,a:clipped(t.v.map(([a,y,b])=>[(a-x)*ux+(b-z)*uz,y ]),len)}))
          .filter(t=>t.a>1e-5);
        for(const tris of all)expect(intersect(tris).map(t=>t.part)).toEqual([owner,owner]);
        const projected=intersect(all[2]!);
        expect(projected.every(t=>close(t.n[0],nx)&&close(t.n[1],0)&&close(t.n[2],nz))).toBe(true);
        expect(projected.reduce((s,t)=>s+t.a,0)).toBeCloseTo(len*y1,3);
        const cornersSeen=new Set(projected.flatMap(t=>t.v.map(([a,y,b])=>
          [Math.round(a/metresPerUnit+surveyOrigin[0]),Math.round(y/metresPerUnit+8),Math.round(b/metresPerUnit+surveyOrigin[2])].join(","))));
        for(const [xx,zz] of [[ax,az],[bx,bz]])for(const yy of [8,704])
          expect(cornersSeen.has([xx,yy,zz].join(","))).toBe(true);
        expect(cornersSeen.size).toBe(4);
        for(const t of [.125,.375,.625,.875]){
          const a=x+u*t,b=z+v*t;
          expect(hasDeck(l,a,b,y0)).toBe(true);
          expect(l.roof?.some(r=>close(r.y,y1)&&r.p[0]<=a+1e-8&&r.p[1]>=a-1e-8&&
            r.p[2]<=b+1e-8&&r.p[3]>=b-1e-8&&close(r.p[2],r.p[4])&&close(r.p[3],r.p[5]))).toBe(true);
        }
      }
      for(const [xx,zz] of [stations[0],stations[3]]){
        const axis=(xx===1024||xx===2216)?0:2;
        const plane=axis===0?sx(xx):sz(zz),along=axis===0?sz(zz):sx(xx);
        const sign=(axis===0?xx===1024:zz===-6032)?1:-1;
        expect(l.walls.some(w=>{
          if(w.plane.axis!==axis||w.plane.sign!==sign||!close(w.plane.at,plane)||along<w.p[0]-1e-6||along>w.p[1]+1e-6)return false;
          const f=(along-w.p[0])/(w.p[1]-w.p[0]);
          return close(w.p[2]+(w.p[4]-w.p[2])*f,y0)&&close(w.p[3]+(w.p[5]-w.p[3])*f,y1);
        })).toBe(true);
      }
    }
  });

  it("reuses corner stock in a shorter annex on two different orientations", () => {
    const room=surveyedLayout().serviceCorners![0]!;
    const t:Layout={
      floors:[{id:"structure.deck.annex",p:[-4,4,-2,2,-2,2],y:0,paint:"plate",depth:.12}],
      walls:[
        {id:"structure.wall.annexW",plane:{axis:0,at:-4,sign:1},p:[-2,2,0,3,0,3],paint:"bulkhead",depth:.12},
        {id:"structure.wall.annexE",plane:{axis:0,at:4,sign:-1},p:[-2,2,0,3,0,3],paint:"bulkhead",depth:.12},
        {id:"structure.wall.annexN",plane:{axis:2,at:-2,sign:1},p:[-4,4,0,3,0,3],paint:"bulkhead",depth:.12},
        {id:"structure.wall.annexS",plane:{axis:2,at:2,sign:-1},p:[-4,4,0,3,0,3],paint:"bulkhead",depth:.12},
      ],
      roof:[{id:"structure.ceiling.annex",p:[-4,4,-2,2,-2,2],y:3,thickness:.2}],
      serviceCorners:[
        {...room,id:"structure.service-corner.annexA",at:[-4,0,-2],yaw:0,returnLength:.2,bevelRun:.75,height:3},
        {...room,id:"structure.service-corner.annexB",at:[4,0,2],yaw:Math.PI,returnLength:.3,bevelRun:1,height:3},
      ],
      gates:[],ramps:[],cowls:[],
    };
    const a=buildStructure(t,2),b=buildStructure({...t,serviceCorners:[]},2);
    expect(a.tri-b.tri).toBe(12);
    const [near,far]=t.serviceCorners!;
    expect(serviceCornerPoint(near!,[0,3,.95]).every((v,i)=>close(v,[-4,3,-1.05][i]!))).toBe(true);
    expect(serviceCornerPoint(far!,[1.3,3,0]).every((v,i)=>close(v,[2.7,3,2][i]!))).toBe(true);
    expect(()=>serviceCornerModule(new Structure(),{...room,returnLength:0})).toThrow(/Invalid service-corner/);
  });


  it("renders only the five original east grate bays with independent binary coverage and their existing static contact", () => {
    const l=surveyedLayout(), g=l.serviceGrates![0]!;
    expect(l.serviceGrates).toHaveLength(1);
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit, sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    const src=[
      [3792,4048,-5848,-4696],[4080,5232,-5400,-5144],
      [4560,4752,-5880,-5432],[4560,4752,-5112,-4664],[5264,5832,-5848,-4696],
    ] as const;
    const seats=boundServiceGrate(g,l.floors);
    expect(seats).toHaveLength(src.length);
    const ids=new Set(seats.map(f=>f.id));
    const ax=(f:typeof seats[number],a:typeof src[number])=>
      close(f.y,0)&&f.p.every((v,i)=>close(v,[sx(a[0]),sx(a[1]),sz(a[2]),sz(a[3]),sz(a[2]),sz(a[3])][i]!));
    for(const r of src)expect(seats.filter(s=>ax(s,r))).toHaveLength(1);
    const bounds=[3760,5864,-5880,-4664].map((v,i)=>Math.fround((i<2?sx:sz)(v))) as [number,number,number,number];

    type XZ=readonly [number,number];
    type V=readonly [number,number,number];
    const swept=(p:XZ[])=>Math.abs(p.reduce((r,a,i)=>{const b=p[(i+1)%p.length]!;return r+a[0]*b[1]-a[1]*b[0];},0))/2;
    const clip=(p:XZ[],[a,b,c,d]:readonly [number,number,number,number])=>{
      let q=p;
      for(const [axis,t,sign] of [[0,a,1],[0,b,-1],[1,c,1],[1,d,-1]] as const){
        const hit:XZ[]=[];
        for(const [i,v] of q.entries()){
          const w=q[(i+1)%q.length]!,g=(v[axis]-t)*sign,h=(w[axis]-t)*sign;
          if(g>=0)hit.push(v);
          if((g>=0)!==(h>=0)){const f=g/(g-h);hit.push([v[0]+f*(w[0]-v[0]),v[1]+f*(w[1]-v[1])]);}
        }
        q=hit;
      }
      return swept(q);
    };
    let first:Uint8Array|undefined;
    for(const lod of [0,1,2] as const){
      const old=buildStructure({...l,serviceGrates:[]},lod), after=buildStructure(l,lod);
      expect(after.tri-old.tri).toBe(-34);
      expect(after.contact).toEqual(old.contact);
      expect(after.ports).toEqual(old.ports);
      expect(after.mechanisms).toEqual(old.mechanisms);
      expect(after.lights).toEqual(old.lights);
      if(lod===2)expect(after.tri).toBeLessThan(15000);
      const alpha=after.meshes.filter(m=>m.surfaceMap?.alpha);
      expect(alpha).toHaveLength(1);
      expect(old.meshes.some(m=>m.surfaceMap?.alpha)).toBe(false);
      const mesh=alpha[0]!, tex=mesh.surfaceMap!;
      expect(mesh.opacity).toBeUndefined();
      expect(tex.alphaCutoff).toBe(.5);
      expect(tex.repeatV).toBe(true);
      expect(tex.rgba.length).toBe(16_384);
      expect(new GallerySurfaceMapBudget().bytes(tex,mesh.positions.length/3)).toBe(16_384+tex.uv.byteLength);
      expect(tex.uv.length).toBe(mesh.positions.length/3*2);
      const opaque=tex.rgba.filter((_,i)=>i%4===3);
      expect(opaque.every(v=>v===0||v===255)).toBe(true);
      expect(opaque.filter(v=>v===255).length/opaque.length).toBeCloseTo(.568,2);
      if(first)expect(tex.rgba).toEqual(first);
      first=tex.rgba;
      expect(new Set(mesh.surfaces?.map(s=>s.part))).toEqual(ids);
      expect(mesh.indices.length/3).toBe(10);

      let top=0,bottom=0;
      const lowerFoot:XZ[][]=[];
      const returnArea=new Map<string,number>();
      for(const m of after.meshes)for(const s of m.surfaces??[])for(let k=s.firstIndex;k<s.firstIndex+s.indexCount;k+=3){
        const idx=[0,1,2].map(j=>m.indices[k+j]!*3);
        const t=idx.map(i=>[m.positions[i]!,m.positions[i+1]!,m.positions[i+2]!] as const);
        const p=t.map(([x,,z])=>[x,z] as const), n=m.normals?.[idx[0]!+1];
        if(ids.has(s.part)){
          expect(m).toBe(mesh);
          expect(t.every(v=>close(v[1],0))&&close(n??0,1)).toBe(true);
          top+=swept(p);
        }
        if(!s.part.startsWith(g.id+".")){
          if(m===mesh)continue;
          if(t.every(v=>close(v[1],0)||close(v[1],-.12))&&Math.abs(n??0)>.999)
            for(const [a,b,c,d] of src)
              expect(clip(p,[Math.fround(sx(a)),Math.fround(sx(b)),Math.fround(sz(c)),Math.fround(sz(d))])).toBeLessThan(1e-5);
          continue;
        }
        expect(m.surfaceMap).toBeUndefined();
        if(s.part.includes(".rim.")){
          expect(t.every(v=>close(v[1],-.5))&&close(n??0,1)).toBe(true);
          bottom+=clip(p,bounds);lowerFoot.push(p);
        } else {
          expect(t.every(v=>close(v[1],-.5)||close(v[1],-.8))).toBe(true);
          expect(close(n??1,0)).toBe(true);
          const [a,b,c]=t as [V,V,V], dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
          const xu=c[0]-a[0],yu=c[1]-a[1],zu=c[2]-a[2];
          const cross=[dy*zu-dz*yu,dz*xu-dx*zu,dx*yu-dy*xu];
          const facing=s.part.endsWith(".near")?2:s.part.endsWith(".far")?2:0;
          const sign=s.part.endsWith(".near")||s.part.endsWith(".west")?1:-1;
          expect(close(m.normals?.[idx[0]!+facing]??0,sign)).toBe(true);
          returnArea.set(s.part,(returnArea.get(s.part)??0)+Math.hypot(...cross)/2);
        }
      }
      expect(top).toBeCloseTo(221.28,3);
      expect(bottom).toBeCloseTo(32.56,3);
      for(const [k,area] of [["near",7.77],["far",7.77],["west",4.32],["east",4.44]] as const)
        expect(returnArea.get(g.id+".return."+k)).toBeCloseTo(area,3);
      for(const p of lowerFoot)expect(clip(p,[Math.fround(sx(3792)),Math.fround(sx(5832)),Math.fround(sz(-5848)),Math.fround(sz(-4696))])).toBeLessThan(1e-5);
      expect(lowerFoot).toHaveLength(8);
    }
  });

  it("binds a rotated grating to exact independent floor instances and fails closed on partial ownership", () => {
    const g={...surveyedLayout().serviceGrates![0]!,id:"structure.service-grate.reuse",at:[4,1,5] as const,
      yaw:Math.PI/2,width:6,length:4,inset:.25,bays:[[-2,-1,-1,1],[.5,1.5,-1.2,1.2]] as const};
    const rect=g.bays.map(([a,b,c,d],i)=>{
      const [x,y,z]=serviceGratePoint(g,[a,0,c]),[u,,v]=serviceGratePoint(g,[b,0,d]);
      return {id:"structure.deck.altGrid."+i,y,paint:"grate" as const,depth:.12,
        p:[Math.min(x,u),Math.max(x,u),Math.min(z,v),Math.max(z,v),Math.min(z,v),Math.max(z,v)] as const};
    });
    const seats=boundServiceGrate(g,rect);
    expect(seats).toEqual(rect);
    const mesh=serviceGratePreview(g,seats);
    expect(mesh.indices.length/3).toBe(4);
    expect(mesh.surfaceMap?.alphaCutoff).toBe(.5);
    expect(()=>boundServiceGrate(g,rect.slice(1))).toThrow(/match native deck/);
    expect(()=>boundServiceGrate(g,[...rect,rect[0]!])).toThrow(/match native deck/);
    expect(()=>boundServiceGrate({...g,bays:[g.bays[0],g.bays[0]]},rect)).toThrow(/Overlapping/);
  });


  it("joins the signed east low docking reveal to its actual floor, shoulders and open source cheeks", () => {
    const l=surveyedLayout(), q=l.dockReveals?.[0]!;
    expect(l.dockReveals).toHaveLength(1);
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit, sy=(y:number)=>(y-surveyOrigin[1])*metresPerUnit;
    const sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    expect(q.at).toEqual([sx(4520),sy(8),sz(-4088)]);
    const retained=l.walls.filter(w=>dockRevealJoins(q,w.plane,w.p,w.depth));
    expect(retained.map(w=>w.id).sort()).toEqual([
      "structure.wall.s3dvvc143ggty4.r1g3sg5ssjwkn6","structure.wall.s45ycufj9kmx8.rpojhtz18a3rn",
      "structure.wall.s3gelwpigb5rzo.r1g3sg5ssjwkn6","structure.wall.s2i57hq3rl66w4.rpojhtz18a3rn",
    ].sort());
    for(const w of retained){
      const reachesFascia=close(w.p[0],sx(4520));
      expect(w.joins).toEqual(reachesFascia?{lowU:[sy(8),sy(96)],coveredTop:true}:{coveredTop:true});
      expect(dockRevealJoins(q,{...w.plane,sign:w.plane.sign===1?-1:1},w.p,w.depth)).toBeUndefined();
      expect(dockRevealJoins(q,w.plane,w.p,q.length+1)).toBeUndefined();
      expect(dockRevealJoins(q,w.plane,[w.p[0],w.p[1],w.p[2],w.p[3]-.05,w.p[4],w.p[5]],w.depth)).toBeUndefined();
      const overrun=w.p[1]+.25;
      expect(dockRevealJoins(q,w.plane,[w.p[0],overrun,w.p[2],w.p[3],w.p[4],
        sy(96)+(overrun-sx(4520))*1.25],w.depth)?.coveredTop).toBeUndefined();
      expect(dockRevealJoins(q,{...w.plane,at:w.plane.at+.01},w.p,w.depth)).toBeUndefined();
    }
    const legacy=new Set(retained.map(w=>w.id));
    const base=buildStructure({...l,dockReveals:[],walls:l.walls.map(w=>legacy.has(w.id)?{...w,joins:{}}:w)},2);
    const near=buildStructure(l,0), mid=buildStructure(l,1), far=buildStructure(l,2);
    expect(far.tri-base.tri).toBe(-4);
    expect(far.tri).toBeLessThan(15000);
    expect(far.contact.length-base.contact.length).toBe(-4*9);
    expect(near.contact).toEqual(far.contact);
    expect(mid.contact).toEqual(far.contact);
    expect(far.ports).toEqual(base.ports);
    expect(far.mechanisms).toEqual(base.mechanisms);
    expect(far.lights).toEqual(base.lights);

    type V=readonly [number,number,number];
    type YZ=readonly [number,number];
    const lo=[sx(4520),sy(8),sz(-4088)],hi=[sx(4648),sy(256),sz(-664)];
    const boundsTouch=(f:V[])=>f[0]!.every((_,i)=>!f.every(v=>v[i]!<lo[i]!-1e-5)&&!f.every(v=>v[i]!>hi[i]!+1e-5));
    const gather=(subject:typeof far)=>{
      const out:{part:string;v:V[];n:V}[]=[];
      for(const m of subject.meshes)for(const r of m.surfaces??[])for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
        const a=[0,1,2].map(j=>m.indices[i+j]!*3);
        const p=a.map(k=>[m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!] as const);
        if(!boundsTouch(p))continue;
        out.push({part:r.part,v:p,n:[m.normals?.[a[0]!]??0,m.normals?.[a[0]!+1]??0,m.normals?.[a[0]!+2]??0]});
      }
      return out;
    };
    const reify=(t:ReturnType<typeof gather>)=>t.filter(f=>f.part.startsWith(q.id+"."));
    const measured=reify(gather(far));
    expect(measured).toHaveLength(8);
    expect(reify(gather(near))).toEqual(measured);
    expect(reify(gather(mid))).toEqual(measured);
    // Genuine source cheek faces stay byte-for-byte. Only the six
    // covered backing caps transfer to the independent fascia/splay owner.
    const old=gather(base), now=gather(far);
    const signature=(v:V[])=>v.flat().join(",");
    const removed=new Set<string>();
    const surfaceArea=([a,b,c]:V[])=>{
      const u=b!.map((x,i)=>x-a![i]!),v=c!.map((x,i)=>x-a![i]!);
      return Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)/2;
    };
    for(const w of retained){
      const front=(a:ReturnType<typeof gather>)=>a.filter(f=>f.part===w.id&&f.v.every(p=>close(p[2],w.plane.at)));
      expect(front(now)).toEqual(front(old));
      expect(front(old).length).toBeGreaterThan(0);
      const caps=old.filter(f=>f.part===w.id&&f.v.every(p=>close(p[0],sx(4520)))&&close(f.n[0],-1));
      expect(caps).toHaveLength(w.joins?.lowU?2:0);
      const upper=old.filter(f=>f.part===w.id&&f.v.every(p=>close(p[1],sy(96)+(p[0]-sx(4520))*1.25))
        &&close(f.n[0],-1/Math.hypot(1,.8))&&close(f.n[1],.8/Math.hypot(1,.8)));
      expect(upper).toHaveLength(2);
      expect(caps.reduce((s,t)=>s+surfaceArea(t.v),0)).toBeCloseTo(w.joins?.lowU?.length ? .132 : 0,5);
      expect(upper.reduce((s,t)=>s+surfaceArea(t.v),0)).toBeCloseTo(w.joins?.lowU?.length ? .268931218 : .038418746,5);
      for(const f of [...caps,...upper])removed.add(signature(f.v));
    }
    expect(removed.size).toBe(12);
    const legacyContact:number[]=[];
    for(let i=0;i<base.contact.length;i+=9){
      const t=base.contact.slice(i,i+9);
      if(!removed.has(t.join(",")))legacyContact.push(...t);
    }
    expect(legacyContact.length).toBe(base.contact.length-108);
    // Keep the earlier dock regression independent of modules appended
    // after it. Exclude exactly the eight proven dock faces, not a suffix.
    const authored=new Set(measured.map(f=>signature(f.v)));
    const currentUntouched:number[]=[];
    for(let i=0;i<far.contact.length;i+=9){
      const face=far.contact.slice(i,i+9);
      if(!authored.has(face.join(",")))currentUntouched.push(...face);
    }
    expect(currentUntouched.length).toBe(far.contact.length-72);
    expect(currentUntouched).toEqual(legacyContact);

    function clip(t:YZ[],[a,b,c,d]:readonly[number,number,number,number]){
      let g=t;
      for(const [axis,edge,sign] of [[0,a,1],[0,b,-1],[1,c,1],[1,d,-1]] as const){
        const out:YZ[]=[];
        for(const [i,p] of g.entries()){
          const n=g[(i+1)%g.length]!,u=(p[axis]-edge)*sign,v=(n[axis]-edge)*sign;
          if(u>=0)out.push(p);
          if((u>=0)!==(v>=0)){const r=u/(u-v);out.push([p[0]+r*(n[0]-p[0]),p[1]+r*(n[1]-p[1])]);}
        }
        g=out;
      }
      return Math.abs(g.reduce((s,[a,b],i)=>{const [u,v]=g[(i+1)%g.length]!;return s+a*v-b*u;},0))/2;
    }
    const model=[[8,96,0,"fascia"],[96,256,.8,"splay"]] as const;
    const spans=[[-4088,-2900,"first"],[-2516,-664,"second"]] as const;
    for(const t of [gather(near),gather(mid),gather(far)]) {
      const area={fascia:0,splay:0};
      for(const [a,b,k,part] of model)for(const [c,d,ordinal] of spans){
        const restore=(y:number)=>sx(4520)+(y-sy(a))*k;
        const witness=t.filter(t=>t.v.every(([x,y])=>close(x,restore(y))))
          .map(t=>({...t,area:clip(t.v.map(([,y,z])=>[y,z]),
            [Math.fround(sy(a)),Math.fround(sy(b)),Math.fround(sz(c)),Math.fround(sz(d))])}))
          .filter(t=>t.area>1e-5);
        expect(witness.map(t=>t.part)).toEqual(Array(2).fill(q.id+"."+part+"."+ordinal));
        for(const s of witness){
          expect(s.n.every((v,i)=>close(v,[-1/Math.hypot(1,k),k/Math.hypot(1,k),0][i]!))).toBe(true);
          area[part]+=s.area*Math.hypot(1,k);
        }
      }
      expect(area.fascia).toBeCloseTo(41.8,3);
      expect(area.splay).toBeCloseTo(97.3274884,3);
    }
    const xOn=(t:V[],y:number,z:number)=>{
      const [a,b,c]=t as [V,V,V],u=b[1]-a[1],v=b[2]-a[2],s=c[1]-a[1],r=c[2]-a[2],D=u*r-v*s;
      if(Math.abs(D)<1e-7)return null;
      const p=((y-a[1])*r-(z-a[2])*s)/D,q=(u*(z-a[2])-v*(y-a[1]))/D;
      if(p<-1e-7||q<-1e-7||p+q>1+1e-7)return null;
      return a[0]+p*(b[0]-a[0])+q*(c[0]-a[0]);
    };
    for(let z=-4084;z<-664;z+=16)for(const y of [12,41,75,93,99,112,144,175,208,236,250]){
      const ts=measured.flatMap(f=>xOn(f.v,sy(y),sz(z))??[]);
      const open=z>-2900&&z<-2516;
      expect(ts.length>0).toBe(!open);
      expect(ts.every(t=>close(t,sx(4520+Math.max(y-96,0)*.8)))).toBe(true);
    }
    // Independent original contact witnesses, not inferred from a portal.
    const wall=(axis:0|2,at:number,sign:number,u:number,y:number)=>l.walls.some(w=>{
      if(w.plane.axis!==axis||w.plane.sign!==sign||!close(w.plane.at,at)||u<w.p[0]-1e-6||u>w.p[1]+1e-6)return false;
      const t=(u-w.p[0])/(w.p[1]-w.p[0]);
      return y>=w.p[2]+t*(w.p[4]-w.p[2])-1e-6&&y<=w.p[3]+t*(w.p[5]-w.p[3])+1e-6;
    });
    for(const [a,b] of spans)for(const t of [.02,.15,.33,.55,.75,.96]){
      const z=sz(a+t*(b-a));
      expect(hasDeck(l,sx(4520),z,sy(8))).toBe(true);
      expect(wall(0,sx(4648),-1,z,sy(256))).toBe(true);
    }
    for(const [z,sign] of [[-2900,1],[-2516,-1]])for(const x of [4520,4552,4616,4632,4644])
      expect(wall(2,sz(z!),sign!,sx(x),sy(96+(x-4520)*1.25))).toBe(true);
  });

  it("reuses the dock reveal's opening and shoulder in independently rotated service-room profiles", () => {
    const p=surveyedLayout().dockReveals![0]!, w=new Structure();
    const a={...p,id:"structure.dock-reveal.testA",at:[2,1,4] as const,yaw:Math.PI/2,length:8,
      opening:[1.5,4] as const,fasciaRise:.6,shoulderRun:.75,shoulderRise:1.25};
    const b={...a,id:"structure.dock-reveal.testB",at:[9,0,-8] as const,yaw:Math.PI,opening:[2.5,5] as const};
    expect(dockRevealPoint(a,[.75,1.85,6]).every((v,i)=>close(v,[8,2.85,3.25][i]!))).toBe(true);
    expect(dockRevealPoint(b,[.75,1.85,6]).every((v,i)=>close(v,[8.25,1.85,-14][i]!))).toBe(true);
    expect(dockRevealJoins(a,{axis:0,at:3.5,sign:1},[3.25,4,1,2.85,1,1.6],.12))
      .toEqual({highU:[1,1.6],coveredTop:true});
    expect(dockRevealJoins(b,{axis:2,at:-13,sign:1},[8.25,9,0,1.85,0,.6],.12))
      .toEqual({highU:[0,.6],coveredTop:true});
    dockRevealModule(w,a);dockRevealModule(w,b);
    expect(w.draws().reduce((s,m)=>s+m.indices.length/3,0)).toBe(16);
    expect(()=>dockRevealModule(new Structure(),{...a,opening:[2,2]})).toThrow(/Invalid dock reveal/);
    expect(()=>dockRevealModule(new Structure(),{...a,opening:[2,9]})).toThrow(/Invalid dock reveal/);
  });

  it("joins the full asymmetric west hangar shoulder with sole face ownership on all LODs", () => {
    // Historical W52 triangle baseline excludes geometries added by later receipts.
    const l={...surveyedLayout(),hangarStrips:[],hangarAftFixtures:[],wallSconces:[],splayedWalls:[],observationBays:[],thresholdBevels:[]}, q=l.hangarShoulders![0]!;
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit;
    const sy=(y:number)=>(y-surveyOrigin[1])*metresPerUnit;
    const sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    const pt=([x,y,z]:readonly[number,number,number])=>[sx(x),sy(y),sz(z)] as const;
    expect(l.hangarShoulders).toHaveLength(1);
    expect(q.at).toEqual(pt([1176,1216,-4088]));
    expect([q.lip.south,q.lip.north,q.lip.east]).toEqual([.5,.8,.8]);
    const ribs=l.walls.filter(w=>hangarShoulderJoins(q,w.plane,w.p,w.depth));
    expect(ribs.map(w=>Math.round(w.plane.at/metresPerUnit+surveyOrigin[2])).sort((a,b)=>a-b))
      .toEqual([-3596,-3524,-3084,-3012,-2572,-2500,-2060,-1988,-1548,-1476]);
    for(const w of ribs) {
      expect(w.joins).toEqual({highU:[sy(1432),sy(1472)]});
      expect(hangarShoulderJoins(q,w.plane,[w.p[0],w.p[1],w.p[2],w.p[3],sy(1390),w.p[5]],w.depth)).toBeUndefined();
      expect(hangarShoulderJoins(q,{...w.plane,at:sz(-3856)},w.p,q.span)).toBeUndefined();
      expect(hangarShoulderJoins(q,w.plane,[w.p[0],w.p[1]+.01,w.p[2],w.p[3],w.p[4],w.p[5]],w.depth)).toBeUndefined();
    }
    const matched=new Set(ribs.map(w=>w.id));
    const prior={...l,hangarShoulders:[],walls:l.walls.map(w=>matched.has(w.id)?{...w,joins:{}}:w)};
    const old=buildStructure(prior,2), all=[0,1,2].map(t=>buildStructure(l,t as 0|1|2));
    const [near,mid,far]=all as [typeof old,typeof old,typeof old];
    expect(far.tri-old.tri).toBe(-2);
    expect(near.tri).toBe(33854);
    expect(far.tri).toBeLessThan(15000);
    expect(far.contact.length-old.contact.length).toBe(-2*9);
    for(const m of all){
      expect(m.ports).toEqual(old.ports);
      expect(m.mechanisms).toEqual(old.mechanisms);
      expect(m.lights).toEqual(old.lights);
      expect(m.contact).toEqual(far.contact);
    }

    type V=readonly[number,number,number];
    const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const gather=(s:typeof old)=>{
      const out:{id:string;v:V[];n:V}[]=[];
      for(const m of s.meshes)for(const r of m.surfaces??[])for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i+=3){
        const p=[0,1,2].map(j=>3*m.indices[i+j]!);
        const v=p.map(j=>[m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!] as const);
        if(v.every(t=>t[1]<sy(1216)-1e-5)||v.every(t=>t[1]>sy(1472)+1e-5)||
           v.every(t=>t[0]<sx(1176)-1e-5)||v.every(t=>t[0]>sx(4648)+1e-5)||
           v.every(t=>t[2]<sz(-4088)-1e-5)||v.every(t=>t[2]>sz(-664)+1e-5))continue;
        const j=p[0]!;
        out.push({id:r.part,v,n:[m.normals?.[j]??0,m.normals?.[j+1]??0,m.normals?.[j+2]??0]});
      }
      return out;
    };
    const before=gather(old), byLevel=all.map(gather), low=byLevel[2]!;
    const removed=new Set<string>();
    for(const w of ribs){
      const of=(f:typeof before)=>f.filter(t=>t.id===w.id);
      const caps=of(before).filter(t=>t.v.every(p=>close(p[0],sx(4392)))&&close(t.n[0],1));
      expect(caps).toHaveLength(2);
      expect(of(low)).toEqual(of(before).filter(t=>!caps.includes(t)));
      for(const t of caps)removed.add(t.v.flat().join(","));
    }
    expect(removed.size).toBe(20);
    const oldUntouched:number[]=[];
    for(let i=0;i<old.contact.length;i+=9) {
      const t=old.contact.slice(i,i+9);
      if(!removed.has(t.join(",")))oldUntouched.push(...t);
    }
    expect(oldUntouched.length).toBe(old.contact.length-20*9);
    expect(far.contact.slice(0,oldUntouched.length)).toEqual(Float32Array.from(oldUntouched));

    // Survey strips checked independently in projected area, including
    // synthetic *back*-faces and the open west end. Do not use builder spans.
    const edge=(x:number,z:number,a:number,b:number,y:number)=>[[x,y,a],[z,y,a],[x,y,b],[z,y,b]] as const;
    const sections=[
      edge(1176,4648,-4088,-664,1216),edge(1176,4584,-4048,-728,1216),
      edge(1176,4392,-3856,-920,1408),edge(1176,4392,-3856,-920,1472),
    ].map(s=>s.map(p=>pt(p).map(Math.fround) as unknown as V));
    type P=readonly [number,number];
    const signed=(p:readonly P[])=>p.reduce((a,[x,y],i)=>{
      const [b,c]=p[(i+1)%p.length]!;return a+x*c-y*b;
    },0)/2;
    const clipped=(p:readonly P[],q:readonly P[])=>{
      let poly=p;
      for(const [i,a] of q.entries()){
        const b=q[(i+1)%q.length]!,qsign=Math.sign(signed(q));
        const d=(p:P)=>((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))*qsign;
        const hit:P[]=[];
        for(const [j,c] of poly.entries()){
          const n=poly[(j+1)%poly.length]!,u=d(c),v=d(n);
          if(u>=0)hit.push(c);
          if((u>=0)!==(v>=0)){const s=u/(u-v);hit.push([c[0]+s*(n[0]-c[0]),c[1]+s*(n[1]-c[1])]);}
        }
        poly=hit;
      }
      return Math.abs(signed(poly));
    };
    for(const a of byLevel){
      const areas:number[]=[];
      for(const [stage,label] of ["plate","bevel","mount"].entries()){
        const [s,t]=[sections[stage]!,sections[stage+1]!];
        let sum=0;
        for(const [side,index,quad] of [
          ["south",2,[s[0]!,s[1]!,t[1]!,t[0]!]],
          ["east",0,[s[1]!,s[3]!,t[3]!,t[1]!]],
          ["north",2,[s[3]!,s[2]!,t[2]!,t[3]!]],
        ] as const){
          const n0:V=side==="south"?[0,0,1]:side==="east"?[-1,0,0]:[0,0,-1];
          const N:V=stage===0?[0,-1,0]:stage===1?[n0[0]*Math.SQRT1_2,-Math.SQRT1_2,n0[2]*Math.SQRT1_2]:n0;
          const drop=stage===0?1:index;
          const toP=(p:V):P=>drop===0?[p[1],p[2]]:drop===1?[p[0],p[2]]:[p[0],p[1]];
          const plane=dot(quad[0]!,N), polygon=quad.map(toP);
          const same=a.filter(t=>t.v.every(p=>close(dot(p,N),plane)))
            .map(t=>({...t,area:clipped(t.v.map(toP),polygon)/Math.abs(N[drop]!)})).filter(t=>t.area>2e-5);
          expect(same.map(t=>t.id)).toEqual(Array(2).fill(q.id+"."+label+"."+side));
          expect(same.every(t=>t.n.every((v,i)=>close(v,N[i]!)))).toBe(true);
          sum+=same.reduce((p,t)=>p+t.area,0);
        }
        areas.push(sum);
      }
      for(const [i,expected] of [89.62,413.7423198,93.68].entries())expect(areas[i]).toBeCloseTo(expected,3);
      const band=a.filter(t=>t.id.startsWith(q.id+"."));
      expect(band).toHaveLength(18);
      expect(band.every(t=>!t.v.every(p=>close(p[0],sx(1176))))).toBe(true);
      // XZ containment proves the middle is not capped by a new pane.
      for(const x of [1280,2704,4260])for(const z of [-3712,-2384,-1040]){
        const d=1e-4,X=sx(x),Z=sz(z),cell=[[X-d,Z-d],[X+d,Z-d],[X+d,Z+d],[X-d,Z+d]] as const;
        expect(band.some(t=>clipped(t.v.map(p=>[p[0],p[2]]),cell)>1e-9)).toBe(false);
      }
    }
    const wall=(axis:0|2,plane:number,sign:number,u:number,y:number)=>l.walls.some(w=>{
      const at=axis===0?sx(plane):sz(plane),along=axis===0?sz(u):sx(u);
      if(w.plane.axis!==axis||w.plane.sign!==sign||!close(w.plane.at,at)||along<w.p[0]-1e-7||along>w.p[1]+1e-7)return false;
      const f=(along-w.p[0])/(w.p[1]-w.p[0]);
      return sy(y)>=w.p[2]+f*(w.p[4]-w.p[2])-1e-6&&sy(y)<=w.p[3]+f*(w.p[5]-w.p[3])+1e-6;
    });
    for(const [axis,n,s,a,b] of [[2,-4088,1,1176,4648],[2,-664,-1,1176,4648],[0,4648,-1,-4088,-664]] as const)
      for(let i=1;i<9;i++)expect(wall(axis,n,s,a+(b-a)*i/9,1216)).toBe(true);
    for(const [start,delta] of [[-4048,192],[-728,-192]])for(let i=1;i<9;i++)
      expect(wall(0,1176,1,start!+delta!*i/9,1216+192*i/9)).toBe(true);
    const roof=l.roof?.find(f=>close(f.y,sy(1472))&&close(f.p[0],sx(1040))&&close(f.p[1],sx(4648)))!;
    expect(roof.p).toEqual([sx(1040),sx(4648),sz(-4088),sz(-664),sz(-4088),sz(-664)]);
    for(const t of low.filter(t=>t.id.startsWith(q.id+".mount.")))for(const [x,y,z] of t.v)
      if(close(y,roof.y))expect(x>=roof.p[0]&&x<=roof.p[1]&&z>=roof.p[2]&&z<=roof.p[3]).toBe(true);

    const alt={...q,id:"structure.hangar-shoulder.alt",at:[0,0,0] as const,yaw:Math.PI/2,
      run:6,span:8,lip:{east:.7,south:.4,north:.5},bevel:.75,rise:.75,mount:.3};
    const w=new Structure();hangarShoulderModule(w,alt);
    expect(w.contact).toHaveLength(18*9);
    expect(hangarShoulderPoint(alt,[4.55,1.05,2.4]).every((x,i)=>close(x,[2.4,1.05,-4.55][i]!))).toBe(true);
    expect(hangarShoulderJoins(alt,{axis:0,at:2.4,sign:1},[-4.55,-1,.85,.95,.85,.95],.12))
      .toEqual({lowU:[.85,.95]});
    expect(hangarShoulderJoins(alt,{axis:0,at:1.2,sign:1},[-4.55,-1,.85,.95,.85,.95],.12)).toBeUndefined();
    expect(()=>hangarShoulderModule(w,{...alt,span:1})).toThrow(/Invalid open hangar shoulder/);
  });

  it("fits only the eight measured two-sided light troughs to their actual ribs at every LOD", async () => {
    // Keep the historical contact suffix isolated from later stock.
    const l={...surveyedLayout(),hangarAftFixtures:[],wallSconces:[],splayedWalls:[],observationBays:[]};
    const bare={...l,hangarStrips:[]};
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit;
    const sy=(y:number)=>(y-surveyOrigin[1])*metresPerUnit;
    const sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    // Source witnesses independent from the installed centre/width recipe.
    const expected=[
      [1240,4392,-3596,-3572,-3548,-3524],
      [1176,4392,-3084,-3060,-3036,-3012],
      [1176,4392,-2572,-2548,-2524,-2500],
      [1176,4392,-2060,-2036,-2012,-1988],
      [1176,4392,-1548,-1524,-1500,-1476],
      [2176,4352,124,148,172,196],
      [2176,4352,636,660,684,708],
      [2176,4352,1148,1172,1196,1220],
    ] as const;
    expect(l.hangarStrips).toHaveLength(8);
    const all=[0,1,2].map(n=>buildStructure(l,n as 0|1|2,[0,1.65,0]));
    let crossLod:Float32Array|undefined;
    for(const [lod,built] of all.entries()){
      const prior=buildStructure(bare,lod as 0|1|2,[0,1.65,0]);
      const alongRib=(z:number,left:number,right:number,sign:number)=>l.walls.filter(w=>
        w.plane.axis===2 && w.plane.sign===sign && close(w.plane.at,sz(z))
          && close(w.p[0],sx(left)) && close(w.p[1],sx(right))
          && close(w.p[2],sy(1432)) && close(w.p[4],sy(1432)));
      const lensDraws=built.meshes.filter(m=>m.material==="star-wars:mb2-structure-hangar-strip");
      expect(lensDraws).toHaveLength(1);
      expect(built.meshes).toHaveLength(prior.meshes.length+1);
      const lens=lensDraws[0]!;
      expect(lens.surfaces).toHaveLength(8);
      expect(lens.indices.length).toBe(48);
      expect(lens.emission).toBeGreaterThan(0);
      expect(lens).toMatchObject({metallic:0,roughness:.95});
      expect(lens.surfaceMap).toBeUndefined();
      expect(lens.unlit).toBeUndefined();
      expect(lens.colors).toBeUndefined();
      expect(lens.opacity).toBeUndefined();
      expect(built.ports).toEqual(prior.ports);
      expect(built.mechanisms).toEqual(prior.mechanisms);
      expect(built.lights).toEqual(prior.lights);
      expect(built.tri-prior.tri).toBe(48);
      expect(built.contact.slice(0,prior.contact.length)).toEqual(prior.contact);
      expect(built.contact.length-prior.contact.length).toBe(48*9);
      expect(built.tri).toBeLessThan(lod===2?15000:35000);
      const existing=built.meshes.filter(m=>m!==lens);
      const identity=(m:(typeof existing)[number])=>[m.part,m.material,m.surfaces?.[0]?.part];
      expect(existing.map(identity)).toEqual(prior.meshes.map(identity));
      for(const [index,saved] of prior.meshes.entries()){
        const current=existing[index]!;
        expect(current.positions.slice(0,saved.positions.length)).toEqual(saved.positions);
        expect(current.normals?.slice(0,saved.normals?.length)).toEqual(saved.normals);
        expect(current.indices.slice(0,saved.indices.length)).toEqual(saved.indices);
        expect(current.surfaces?.slice(0,saved.surfaces?.length)).toEqual(saved.surfaces);
        if(saved.material!=="star-wars:mb2-structure-bulkhead")expect(current.positions.length).toBe(saved.positions.length);
      }
      if(!crossLod)crossLod=built.contact;
      else expect(built.contact).toEqual(crossLod);
      const sum=[0,0,0];
      const authoredContact:number[]=[];
      for(const [i,[start,end,a,b,c,d]] of expected.entries()){
        const o=l.hangarStrips![i]!;
        const r0=alongRib(a,start,end,-1),r1=alongRib(d,start,end,1);
        expect(r0).toHaveLength(1);
        expect(r1).toHaveLength(1);
        const L=(x:number,z:number,y:number)=>[sx(x),sy(y),sz(z)] as const;
        const upperWest0=L(start,a,1432),upperWest1=L(end,a,1432);
        const upperEast0=L(start,d,1432),upperEast1=L(end,d,1432);
        const lowerWest0=L(start,b,1408),lowerWest1=L(end,b,1408);
        const lowerEast0=L(start,c,1408),lowerEast1=L(end,c,1408);
        const traced=[
          [".splay.left",[upperWest0,upperWest1,lowerWest1,lowerWest0],[0,-Math.SQRT1_2,-Math.SQRT1_2]],
          [".splay.right",[lowerEast0,lowerEast1,upperEast1,upperEast0],[0,-Math.SQRT1_2,Math.SQRT1_2]],
          [".lens",[lowerWest0,lowerWest1,lowerEast1,lowerEast0],[0,-1,0]],
        ] as const;
        for(const [f,[suffix,[v0,v1,v2,v3],normal]] of traced.entries()){
          const part=o.id+suffix;
          const m=f===2?lens:built.meshes.find(m=>m.material==="star-wars:mb2-structure-bulkhead")!;
          const own=m.surfaces?.filter(r=>r.part===part)??[];
          expect(own).toHaveLength(1);
          const r=own[0]!;
          expect(r.indexCount).toBe(6);
          const coords=[v0,v1,v2,v0,v2,v3].flat().map(Math.fround);
          const actual:number[]=[];
          for(let index=r.firstIndex;index<r.firstIndex+6;index++){
            const offset=m.indices[index]!*3;
            actual.push(...m.positions.slice(offset,offset+3));
            expect(m.normals?.slice(offset,offset+3).every((n,i)=>close(n,normal[i]!))).toBe(true);
          }
          // Order expresses the signed faces, not just an unsigned extent.
          expect(actual).toEqual(coords);
          authoredContact.push(...actual);
          for(let index=0;index<18;index+=9){
            const u=actual.slice(index+3,index+6).map((v,i)=>v-actual[index+i]!);
            const v=actual.slice(index+6,index+9).map((v,i)=>v-actual[index+i]!);
            sum[f]=sum[f]!+Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)/2;
          }
        }
        // Each upper edge must actually land on both uploaded forward rib
        // faces, not just on matching descriptive wall bounds.
        for(const [wall,edge] of [[r0[0]!,[upperWest0,upperWest1]],[r1[0]!,[upperEast0,upperEast1]]] as const){
          const m=built.meshes.find(m=>m.surfaces?.some(r=>r.part===wall.id))!;
          const r=m.surfaces!.find(r=>r.part===wall.id)!;
          const points=Array.from(m.indices.slice(r.firstIndex,r.firstIndex+r.indexCount),index=>m.positions.slice(3*index,3*index+3));
          for(const pin of edge)expect(points.some(p=>p.every((v,i)=>v===Math.fround(pin[i]!)))).toBe(true);
        }
      }
      expect(sum[2]).toBeCloseTo(84.54,3);
      expect(sum[0]!+sum[1]!).toBeCloseTo(239.11524,3);
      expect(Float32Array.from(authoredContact)).toEqual(built.contact.slice(prior.contact.length));
      // Both incompatible aft positions retain the previous geometry; no
      // inferred stock and no glow beyond the eight admitted source strips.
      expect(lens.positions.every((v,i)=>i%3!==2||v<sz(2100))).toBe(true);
    }
    const representative=all[2]!;
    const {construction}=await structuralContract(l,representative.meshes,representative.contact,representative.ports,2);
    expect(construction.parts.filter(p=>p.type.endsWith(".hangar-strip-lens"))).toHaveLength(8);
    expect(construction.parts.filter(p=>p.type.endsWith(".hangar-strip-splay"))).toHaveLength(16);
  });

  it("builds a different rotated light-trough section with no end caps", () => {
    const o={id:"structure.hangar-strip.alternate",at:[1,3,7] as const,yaw:Math.PI/2,
      length:4,opening:.75,lens:.45,drop:.22,surround:"frame",face:"hangar-strip"} as const;
    const w=new Structure();
    hangarStripModule(w,o);
    expect(w.contact).toHaveLength(54);
    const draws=w.draws();
    expect(draws).toHaveLength(2);
    const lens=draws.find(m=>m.material.endsWith("-hangar-strip"))!;
    expect(lens.positions.slice(0,3)).toEqual(Float32Array.from([.775,2.78,7]));
    expect(Math.min(...Array.from(lens.positions).filter((_,i)=>i%3===2))).toBe(3);
    const entries=w.contact;
    for(let i=0;i<entries.length;i+=9)
      expect(entries[i+2]===entries[i+5]&&entries[i+2]===entries[i+8]).toBe(false);
    expect(()=>hangarStripModule(new Structure(),{...o,lens:o.opening})).toThrow(/Invalid hangar strip section/);
    expect(()=>hangarStripModule(new Structure(),{...o,drop:0})).toThrow(/Invalid hangar strip section/);
  });

  it("installs only the signed aft one-sided lights with their original four open bearings", async () => {
    // Keep the historical contact suffix isolated from later stock.
    const l={...surveyedLayout(),wallSconces:[],splayedWalls:[],observationBays:[]}, bare={...l,hangarAftFixtures:[]};
    const sx=(x:number)=>(x-surveyOrigin[0])*metresPerUnit, sy=(y:number)=>(y-surveyOrigin[1])*metresPerUnit;
    const sz=(z:number)=>(z-surveyOrigin[2])*metresPerUnit;
    type V=readonly[number,number,number];
    const P=(x:number,y:number,z:number):V=>[sx(x),sy(y),sz(z)];
    const contactKey=(verts:number[])=>verts.join(",");
    const known=[[2100,2124,2148,2068,2260],[2564,2588,2612,2452,2644]] as const;
    expect(l.hangarAftFixtures).toHaveLength(2);
    let far:ReturnType<typeof buildStructure>|undefined;
    for(const lod of [2,0,1] as const){
      const built=buildStructure(l,lod,[0,1.65,0]), prior=buildStructure(bare,lod,[0,1.65,0]);
      expect(built.tri-prior.tri).toBe(16);
      const key=(m:(typeof built.meshes)[number])=>[m.part,m.material,m.surfaces?.[0]?.part];
      const isGlow=(m:(typeof built.meshes)[number])=>m.part==="structure"&&m.material==="star-wars:mb2-structure-light";
      const added=lod===2 ? 1 : 0;
      expect(built.meshes).toHaveLength(prior.meshes.length+added);
      expect(prior.meshes.filter(isGlow)).toHaveLength(1-added);
      const glowing=built.meshes.filter(isGlow);
      expect(glowing).toHaveLength(1);
      const ends=l.hangarAftFixtures!.flatMap(f=>[".west.return",".east.return"].map(s=>f.strip.id+s));
      const lit=glowing[0]!.surfaces?.filter(r=>r.part.startsWith("structure.hangar-aft-fixture."));
      expect(lit?.map(r=>r.part)).toEqual(ends);
      expect(lit?.every(r=>r.indexCount===6)).toBe(true);
      if(added)expect(glowing[0]!.surfaces).toHaveLength(4);
      const sameOrder=added?built.meshes.filter(m=>!isGlow(m)):built.meshes;
      expect(sameOrder.map(key)).toEqual(prior.meshes.map(key));
      const changed=new Set(["star-wars:mb2-structure-bulkhead","star-wars:mb2-structure-light",
        "star-wars:mb2-structure-hangar-strip"]);
      for(const [j,old] of prior.meshes.entries()){
        if(old.part==="structure"&&changed.has(old.material))continue;
        const now=sameOrder[j]!;
        for(const k of ["positions","normals","indices"] as const){
          const a=old[k],b=now[k];
          expect(b?.length).toBe(a?.length);
          expect(b?.constructor).toBe(a?.constructor);
          if(a)expect(a.every((q,i)=>Object.is(q,b?.[i]))).toBe(true);
        }
        expect(now.surfaces).toEqual(old.surfaces);
        expect(now.surfaceMap).toEqual(old.surfaceMap);
      }
      expect(built.ports).toEqual(prior.ports);
      expect(built.mechanisms).toEqual(prior.mechanisms);
      expect(built.lights).toEqual(prior.lights);
      expect(built.tri).toBeLessThan(lod===2?15000:35000);
      if(far)expect(built.contact).toEqual(far.contact); else far=built;

      const geom=(meshes:typeof built.meshes,id:string)=>{
        const faces:{p:number[];n:number[]}[]=[];
        for(const m of meshes)for(const r of m.surfaces??[])if(r.part===id){
          for(let index=r.firstIndex;index<r.firstIndex+r.indexCount;index+=3){
            const iii=[0,1,2].map(a=>3*m.indices[index+a]!);
            faces.push({p:iii.flatMap(i=>Array.from(m.positions.slice(i,i+3))),n:Array.from(m.normals!.slice(iii[0],iii[0]!+3))});
          }
        }
        return faces;
      };
      const count=built.meshes.flatMap(m=>m.surfaces??[]).filter(r=>r.part.startsWith("structure.hangar-aft-fixture."));
      expect(count).toHaveLength(12);
      const oldCaps=new Set<string>(), change:number[]=[];
      let signedArea=0;
      for(const [i,[outer,a,b,s0,s1]] of known.entries()){
        const f=l.hangarAftFixtures![i]!;
        const X=[1920,4608] as const, lo=704, top=1472;
        const faces=[
          [".splay.left",[P(X[0],1432,outer),P(X[1],1432,outer),P(X[1],1408,a),P(X[0],1408,a)],[0,-Math.SQRT1_2,-Math.SQRT1_2]],
          [".lens",[P(X[0],1408,a),P(X[1],1408,a),P(X[1],1408,b),P(X[0],1408,b)],[0,-1,0]],
          [".west.bearing",[P(X[0],lo,s0),P(X[0],top,s0),P(X[0],top,s1),P(X[0],lo,s1)],[1,0,0]],
          [".east.bearing",[P(X[1],lo,s1),P(X[1],top,s1),P(X[1],top,s0),P(X[1],lo,s0)],[-1,0,0]],
          [".west.return",[P(1856,lo,s0),P(1856,top,s0),P(X[0],top,s0),P(X[0],lo,s0)],[0,0,-1]],
          [".east.return",[P(X[1],lo,s0),P(X[1],top,s0),P(4672,top,s0),P(4672,lo,s0)],[0,0,-1]],
        ] as const;
        for(const [suffix,[v0,v1,v2,v3],n] of faces){
          const got=geom(built.meshes,f.strip.id+suffix);
          expect(got).toHaveLength(2);
          expect(got.flatMap(g=>g.p)).toEqual([v0,v1,v2,v0,v2,v3].flat().map(Math.fround));
          expect(got.every(g=>g.n.every((q,i)=>close(q,n[i]!)))).toBe(true);
          for(const {p} of got){
            change.push(...p);
            const u=p.slice(3,6).map((v,i)=>v-p[i]!),v=p.slice(6,9).map((v,i)=>v-p[i]!);
            signedArea+=Math.hypot(u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!)/2;
          }
        }
        const hits=l.walls.filter(w=>aftHangarFixtureJoins(f,w.plane,w.p,w.depth));
        expect(hits).toHaveLength(1);
        const w=hits[0]!;
        expect(w.plane.axis).toBe(2);
        expect(close(w.plane.at,sz(outer))).toBe(true);
        for(const cap of [[sx(X[0]),-1],[sx(X[1]),1]] as const){
          const test=(e:{p:number[];n:number[]})=>e.p.every((q,k)=>k%3!==0||close(q,cap[0]))&&close(e.n[0]!,cap[1]);
          const old=geom(prior.meshes,w.id).filter(test);
          expect(old).toHaveLength(2);
          expect(geom(built.meshes,w.id).filter(test)).toHaveLength(0);
          for(const t of old)oldCaps.add(contactKey(t.p));
        }
        const ordinary=geom(prior.meshes,w.id).filter(p=>!oldCaps.has(contactKey(p.p)));
        expect(geom(built.meshes,w.id)).toEqual(ordinary);
        const topBearing=(axis:number,x:number,n:number)=>l.walls.filter(w=>w.plane.axis===axis
          && w.plane.sign===n && close(w.plane.at,sx(x)) && w.p[0]<sz(s0) && w.p[1]>sz(s1)
          && w.p[2]<sy(lo) && close(w.p[3],sy(top)) && w.p[4]<sy(lo) && close(w.p[5],sy(top)));
        for(const [x,sign] of [[1856,1],[4672,-1]] as const){
          const existing=topBearing(0,x,sign);
          expect(existing).toHaveLength(1);
          // The entire outer return edge lies on the current envelope
          // plane, between the original deck and roof, not in midair.
          const faces=geom(built.meshes,existing[0]!.id).filter(t=>close(t.n[0]!,sign));
          expect(faces.length).toBeGreaterThan(0);
          expect(faces.some(t=>t.p.some((value,j)=>j%3===0&&close(value,sx(x))))).toBe(true);
        }
        const material=(part:string)=>built.meshes.find(m=>m.surfaces?.some(s=>s.part===f.strip.id+part))!;
        expect(material(".lens").material).toBe("star-wars:mb2-structure-hangar-strip");
        expect(material(".west.return").material).toBe("star-wars:mb2-structure-light");
        expect(material(".east.bearing").emission??0).toBe(0);
      }
      expect(signedArea).toBeCloseTo(171.550545418,3);
      expect(oldCaps.size).toBe(8);
      const keep=[];
      for(let j=0;j<prior.contact.length;j+=9){const t=Array.from(prior.contact.slice(j,j+9));if(!oldCaps.has(contactKey(t)))keep.push(...t);}
      expect(keep.length).toBe(prior.contact.length-72);
      expect(built.contact).toEqual(Float32Array.from([...keep,...change]));
    }
    const proof=await structuralContract(l,far!.meshes,far!.contact,far!.ports,2);
    for(const [name,n] of [["hangar-aft-bearing",4],["hangar-aft-emissive-return",4],["hangar-aft-lens",2],["hangar-aft-splay",2]] as const)
      expect(proof.construction.parts.filter(p=>p.type.endsWith("."+name))).toHaveLength(n);
  });

  it("reuses a quarter-turned one-sided fixture without granting uncovered rib caps", () => {
    const f=surveyedLayout().hangarAftFixtures![0]!;
    const test={...f,strip:{...f.strip,id:"structure.hangar-aft-fixture.rotated",at:[0,1,0] as const,yaw:Math.PI/2,
      length:4,opening:.75,lens:.24,drop:.3},seat:{...f.seat,lowerV:-.6,upperV:1,below:.55,above:.3,backset:.25}};
    const w=new Structure();
    aftHangarFixtureModule(w,test);
    const ports:Profile=[-4,0,1,1.3,1,1.3], plane={axis:0,at:-.375,sign:-1} as const;
    expect(aftHangarFixtureJoins(test,plane,ports,.11)).toEqual({lowU:[1,1.3],highU:[1,1.3]});
    for(const [p,o,d] of [[plane,[-3.9,0,1,1.3,1,1.3],.11],[plane,ports,1.5],[{...plane,sign:1},ports,.11],[plane,[-4,0,1,1.35,1,1.3],.11]] as const)
      expect(aftHangarFixtureJoins(test,p,o,d)).toBeUndefined();
    expect(w.contact).toHaveLength(12*9);
    expect(w.draws().flatMap(m=>m.surfaces??[]).map(r=>r.part).some(p=>p.endsWith(".splay.right"))).toBe(false);
    expect(()=>aftHangarFixtureModule(new Structure(),{...test,seat:{...test.seat,upperV:.11}})).toThrow(/Invalid one-sided hangar bearing/);
  });

  it("seats six independent original aft bracket lamps without adding contacts, parts for glow cards or local lights", () => {
    const l=surveyedLayout(),bare={...l,wallSconces:[]};
    const scale=(n:number,axis:number)=>(n-surveyOrigin[axis]!)*metresPerUnit;
    expect(l.wallSconces?.map(o=>o.id)).toEqual(["west","east"].flatMap(side=>
      [1968,2352,2736].map(z=>"structure.wall-sconce."+side+".z"+z)));
    const anchorY=scale(830.28125,1);
    for(const lod of [0,1,2] as const){
      const before=buildStructure(bare,lod,[0,1.65,0]),after=buildStructure(l,lod,[0,1.65,0]);
      expect(after.contact).toEqual(before.contact);
      expect(after.ports).toEqual(before.ports);
      expect(after.mechanisms).toEqual(before.mechanisms);
      expect(after.lights).toEqual(before.lights);
      expect(after.tri-before.tri).toBe([528,480,108][lod]);
      expect(after.tri).toBeLessThan(lod===2?15000:35000);
      expect(after.meshes).toHaveLength(before.meshes.length);
      for(const [i,o] of l.wallSconces!.entries()){
        const sign=i<3?1:-1, wall=scale(i<3?1856:4672,0), z=scale([1968,2352,2736][i%3]!-.46875*sign,2);
        expect(o.at.every((c,i)=>close(c,[wall,anchorY,z][i]!))).toBe(true);
        const host=l.walls.filter(w=>w.plane.axis===0&&w.plane.sign===sign&&close(w.plane.at,wall)
          &&w.p[0]<z-o.span/2&&w.p[1]>z+o.span/2
          &&w.p[2]<anchorY&&w.p[4]<anchorY&&w.p[3]>anchorY+o.rise&&w.p[5]>anchorY+o.rise);
        expect(host).toHaveLength(1);
        const draw=after.meshes.find(m=>m.surfaces?.some(s=>s.part===host[0]!.id))!;
        expect(draw.surfaces?.filter(p=>p.part===host[0]!.id).some(p=>{
          const idx=draw.indices[p.firstIndex]!*3;
          return close(draw.positions[idx]!,wall)&&close(draw.normals![idx]!,sign);
        })).toBe(true);
        const seen:string[]=[], vertices:number[][]=[]; let optical=0,touch=0;
        for(const m of after.meshes)for(const s of m.surfaces??[]){
          if(!s.part.startsWith(o.id+"."))continue;
          seen.push(s.part.slice(o.id.length+1));
          for(let j=s.firstIndex;j<s.firstIndex+s.indexCount;j+=3){
            const ks=[0,1,2].map(k=>3*m.indices[j+k]!);
            const pp=ks.map(k=>Array.from(m.positions.slice(k,k+3)));
            vertices.push(...pp);
            // No false luminous projection, hidden backface or inverted diode.
            expect(pp.every(p=>close(p[0]!,wall))).toBe(false);
            touch+=pp.filter(p=>close(p[0]!,wall)).length;
            if(s.part===o.id+".lens"){
              optical++;
              expect(m.emission).toBeGreaterThan(0);
              expect(m.normals![ks[0]!]!*sign).toBeGreaterThan(.3);
              expect(m.normals![ks[0]!+1]).toBeLessThan(-.3);
            }else expect(m.emission??0).toBe(0);
          }
        }
        expect(new Set(seen)).toEqual(new Set(lod===2?["shade","lens"]:
          ["mount-left","mount-right","tie-left","tie-right","shade","lens"]));
        expect(touch).toBeGreaterThanOrEqual(4);
        expect(optical).toBe(2);
        expect(vertices.every(v=>(v[0]!-wall)*sign>=-1e-5)).toBe(true);
        const extent=[0,1,2].map(i=>vertices.map(p=>p[i]!));
        expect(Math.min(...extent[0]!.map(p=>(p-wall)*sign))).toBeCloseTo(0,5);
        expect(Math.max(...extent[0]!.map(p=>(p-wall)*sign))).toBeCloseTo(o.depth,5);
        expect(Math.min(...extent[1]!)).toBeCloseTo(anchorY,5);
        expect(Math.max(...extent[1]!)).toBeCloseTo(anchorY+o.rise,5);
        expect(Math.min(...extent[2]!)).toBeCloseTo(z-o.span/2,5);
        expect(Math.max(...extent[2]!)).toBeCloseTo(z+o.span/2,5);
      }
    }
  });
  it("reuses the optical body in a shorter rotated alternate bay without extra contacts", () => {
    const layout=alternateLayout(), base=buildStructure(layout,2);
    const q={...surveyedLayout().wallSconces![0]!,id:"structure.wall-sconce.reuse",
      at:[0,.8,1] as const,yaw:Math.PI/6,span:1.01,rise:.24,depth:.22,lensRatio:.43};
    const w=new Structure();
    wallSconceModule(w,q,0);
    expect(w.contact).toHaveLength(0);
    expect(w.draws().reduce((n,m)=>n+m.indices.length/3,0)).toBe(88);
    expect(wallSconcePoint(q,[0,0,.22]).every((v,i)=>close(v,[.11,.8,1+.22*Math.cos(Math.PI/6)][i]!))).toBe(true);
    const built=buildStructure({...layout,wallSconces:[q]},2);
    expect(built.contact).toEqual(base.contact);
    expect(built.tri-base.tri).toBe(18);
    expect(built.ports).toEqual(base.ports);
    expect(()=>wallSconceModule(new Structure(),{...q,lensRatio:.7},0)).toThrow(/Invalid wall sconce recipe/);
  });
  

  it("restores the original east splayed room wall, with signed trim and independent tier budgets", () => {
    type Point = readonly [number, number, number];
    type Triangle = readonly [Point, Point, Point];
    const layout = surveyedLayout(), key = "structure.wall.splayed-east-side";
    expect(layout.splayedWalls?.map(w => w.id)).toEqual([key]);
    const raw = ([x, y, z]: Point): Point => [
      (x-surveyOrigin[0])*metresPerUnit, (y-surveyOrigin[1])*metresPerUnit,
      (z-surveyOrigin[2])*metresPerUnit,
    ];
    // Indexed source primitives 75/3/72 establish the three signed wall
    // planes. Material 2 gives the two horizontal reveals, not another wall.
    const expected = [
      ["recess", 2, 31.90465796713703, [Math.SQRT1_2,0,-Math.SQRT1_2]],
      ["plinth", 2, 4.652762620207483, [Math.SQRT1_2,0,-Math.SQRT1_2]],
      ["header", 2, 7.311484117468902, [Math.SQRT1_2,0,-Math.SQRT1_2]],
      ["plinth.return", 4, 1.935, [0,1,0]],
      ["header.return", 2, 1.9, [0,-1,0]],
    ] as const;
    const subtract = (a: Point, b: Point): Point => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
    const cross = ([x,y,z]: Point,[a,b,c]: Point): Point => [y*c-z*b,z*a-x*c,x*b-y*a];
    const dot = ([x,y,z]: Point,[a,b,c]: Point) => x*a+y*b+z*c;
    const normal = ([a,b,c]: Triangle) => cross(subtract(b,a),subtract(c,a));
    /** Test one real signed plane and bounded triangle, including edge seats. */
    const covers = (t: Triangle, p: Point, sign: Point) => {
      const n = normal(t), len = Math.hypot(...n);
      if (dot(n,sign) < .9999*len || Math.abs(dot(n,subtract(p,t[0]))) > 2e-6*len) return false;
      return t.every((a,i) => {
        const b=t[(i+1)%3]!, edge=subtract(b,a);
        return dot(cross(edge,subtract(p,a)),n) >= -2e-6*len*Math.hypot(...edge);
      });
    };
    const contactFaces = (c: Float32Array): Triangle[] => {
      const at = (i: number): Point => [c[i]!,c[i+1]!,c[i+2]!];
      return Array.from({length:c.length/9},(_,i) => [at(i*9),at(i*9+3),at(i*9+6)]);
    };

    for (const tier of [0,1,2] as const) {
      const before = buildStructure({...layout,splayedWalls:[]},tier);
      const built = buildStructure(layout,tier);
      expect(built.tri-before.tri).toBe(12);
      expect(built.tri).toBeLessThan(tier===2?15000:35000);
      expect(built.meshes).toHaveLength(before.meshes.length);
      expect(built.ports).toEqual(before.ports);
      expect(built.mechanisms).toEqual(before.mechanisms);
      expect(built.lights).toEqual(before.lights);
      const bytes = (a: ArrayBufferView) => Buffer.from(a.buffer,a.byteOffset,a.byteLength);
      expect(bytes(built.contact.subarray(0,before.contact.length)).equals(bytes(before.contact))).toBe(true);
      const added = new Map<string,Triangle[]>();
      for (const [i,m] of built.meshes.entries()) {
        // The procedural coverage draw and ordinary opaque grate share
        // a material key, so compare the immutable ordered draw streams.
        const original=before.meshes[i]!;
        expect([m.material,m.part]).toEqual([original.material,original.part]);
        expect(m.surfaces!.slice(0,original.surfaces!.length)).toEqual(original.surfaces);
        expect(bytes(m.positions.subarray(0,original.positions.length)).equals(bytes(original.positions))).toBe(true);
        expect(bytes(m.indices.subarray(0,original.indices.length)).equals(bytes(original.indices))).toBe(true);
        expect(bytes(m.normals!.subarray(0,original.normals!.length)).equals(bytes(original.normals!))).toBe(true);
        for(const span of m.surfaces!.slice(original.surfaces!.length)){
          expect(span.part.startsWith(key+".")).toBe(true);
          const faces: Triangle[] = [];
          const at = (i: number): Point => {
            const j=m.indices[i]!*3;
            return [m.positions[j]!,m.positions[j+1]!,m.positions[j+2]!];
          };
          for(let i=span.firstIndex;i<span.firstIndex+span.indexCount;i+=3)
            faces.push([at(i),at(i+1),at(i+2)]);
          added.set(span.part.slice(key.length+1),faces);
        }
      }
      expect(added.size).toBe(expected.length);
      for(const [name,count,area,sign] of expected){
        const faces = added.get(name)!;
        expect(faces).toHaveLength(count);
        let coveredArea=0;
        for(const t of faces){
          const n=normal(t), len=Math.hypot(...n);
          expect(dot(n,sign)/len).toBeCloseTo(1,6);
          coveredArea+=len/2;
        }
        expect(coveredArea,name).toBeCloseTo(area,5);
      }
      const mark=(t: Triangle)=>t.flat().join(",");
      expect(contactFaces(built.contact.subarray(before.contact.length)).map(mark).sort())
        .toEqual([...added.values()].flat().map(mark).sort());
      const base = contactFaces(before.contact);
      for (const f of [0,.15625,.3125,.5,.75,1]) {
        const x=4824+384*f,z=-3416+384*f;
        const u=4848+376*f,v=-3424+376*f;
        for (const [a,b] of [[x,z],[u,v]] as const) {
          expect(base.some(t=>covers(t,raw([a,8,b]),[0,1,0])),"original floor support").toBe(true);
          expect(base.some(t=>covers(t,raw([a,384,b]),[0,-1,0])),"existing ceiling seat").toBe(true);
        }
        const middle=raw([x,196,z]), side=[Math.SQRT1_2,0,-Math.SQRT1_2] as const;
        expect(base.some(t=>covers(t,middle,side)),"no preexisting angled wall").toBe(false);
        expect(added.get("recess")!.some(t=>covers(t,middle,side)),"recess is solid").toBe(true);
      }
      expect(base.some(t=>covers(t,raw([4824,196,-3416]),[1,0,0])),"axial start bearing").toBe(true);
      // The visible gap between the two projecting bands is a recess, not
      // an opening at this plane and not a complete closure at the front.
      const recessMouth=raw([5036,180,-3236]);
      expect([...added.values()].flat().some(t=>covers(t,recessMouth,[Math.SQRT1_2,0,-Math.SQRT1_2])))
        .toBe(false);
    }
  });

  it("reuses the splayed wall dimensions at another yaw without copied placement or miter bodies", () => {
    const o = {
      id:"structure.wall.alternate-recess", at:[-17,2,11] as const, yaw:Math.PI/7,
      length:3.4,height:3.1,plinthHeight:.25,headerHeight:.51,inset:.35,frontLead:.2,
      coats:["bulkhead","frame","bulkhead"] as const,
    };
    const w=new Structure();
    splayedWallModule(w,o);
    expect(w.contact).toHaveLength(10*9);
    const x=-17+3.4*Math.cos(Math.PI/7),
      z=11-3.4*Math.sin(Math.PI/7);
    expect(w.contact.some((k,i)=>i%3===0 && close(k,x) && close(w.contact[i+1]!,5.1)
      && close(w.contact[i+2]!,z))).toBe(true);
    expect(()=>splayedWallModule(new Structure(),{...o,lowerMiters:[[1,.2],[0,.1]]}))
      .toThrow(/Crossed splayed wall returns/);
    expect(()=>splayedWallModule(new Structure(),{...o,headerHeight:3}))
      .toThrow(/Invalid splayed wall dimensions/);
  });

  it("provides opposing native square passage ports independent of LOD", () => {
    const l = surveyedLayout(),
      g = l.gates[1]!,
      a = sockets(g, -1),
      b = sockets(g, 1);
    expect(close(Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]), g.depth)).toBe(true);
    expect(close(Math.abs(a.yaw - b.yaw), Math.PI)).toBe(true);
    const run = {
      id: "proof",
      a,
      b,
      from: "a",
      to: "b",
      turn: 0,
      length: g.depth,
      steps: 0,
      door: "none" as const,
      open: true,
      finish: {} as never,
    };
    expect(matchPassageEndpoint(a, run)).toBe(0);
    expect(matchPassageEndpoint(b, run)).toBe(1);
    expect(() => matchPassageEndpoint({ ...a, width: a.width + 0.01 }, run)).toThrow(
      /does not fit/,
    );
    const near = buildStructure(l, 0),
      mid = buildStructure(l, 1),
      far = buildStructure(l, 2);
    expect(near.ports).toHaveLength(26);
    expect(near.ports).toEqual(far.ports);
    expect(mid.tri).toBeLessThan(near.tri);
    expect(far.tri).toBeLessThan(mid.tri);
    expect(near.contact).toEqual(far.contact);
    expect(far.tri).toBeLessThan(15_000);
    for (const m of near.meshes) {
      expect(m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite)).toBe(true);
      let idx = 0;
      for (const r of m.surfaces ?? []) {
        if (r.firstIndex !== idx || !r.part.startsWith("structure.") || r.indexCount % 3 !== 0)
          throw new Error("Invalid semantic coverage");
        idx += r.indexCount;
      }
      expect(idx).toBe(m.indices.length);
      expect(m.indices.every((i) => i < m.positions.length / 3)).toBe(true);
      for (let i = 0; i < m.indices.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((j) => {
          const k = 3 * (m.indices[i + j] ?? NaN);
          return [m.positions[k]!, m.positions[k + 1]!, m.positions[k + 2]!] as const;
        }) as [[number, number, number], [number, number, number], [number, number, number]];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
        const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
        if (
          !(
            Math.hypot(
              u[1] * v[2] - u[2] * v[1],
              u[2] * v[0] - u[0] * v[2],
              u[0] * v[1] - u[1] * v[0],
            ) >= 1e-10
          )
        )
          throw new Error("Degenerate face in upload");
      }
    }
  });
  it("emits the same module families in a different layout", () => {
    const t = alternateLayout(),
      a = buildStructure(t, 0);
    const b = buildStructure(surveyedLayout(), 0);
    expect(t.gates.map((g) => g.width)).toEqual([3.6, 4, 3.05]);
    expect(a.ports).toHaveLength(6);
    expect(a.tri).toBeLessThan(b.tri / 8);
    for (const tag of [".deck.", ".wall.", ".gate."]) {
      expect(a.meshes.some((m) => m.surfaces?.some((r) => r.part.includes(tag)))).toBe(true);
      expect(b.meshes.some((m) => m.surfaces?.some((r) => r.part.includes(tag)))).toBe(true);
    }
  });
});
