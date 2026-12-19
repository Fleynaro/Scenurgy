import { GallerySurfaceIndex } from "@scenurgy/asset-runtime";
import { hangarWallRib } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/embedded-hangar-rib";
import { Structure } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/modules";
import { hangarWallDetail } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/embedded-hangar-wall-detail";
import { describe, expect, it } from "vitest";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildMb2EmbeddedHangar, mb2EmbeddedHangarSize } from "../../../asset-packs/star-wars/levels/mb2-sdestroyer/embedded-hangar";
import type { Vec3 } from "@scenurgy/contracts";

const base="mb2Hangar.port";
const levels=([0,1,2] as const).map(lod=>buildMb2EmbeddedHangar(lod,base));

/** Find the first positive-distance intersection with an axis-parallel ray
 * through a triangle soup. The barycentric test is independent of the
 * builder's planes / boxes and treats either winding as an obstruction. */
function ray(meshes: readonly GalleryMesh[], origin: Vec3, axis: 0|1|2, sign=1) {
  const u=(axis+1)%3,v=(axis+2)%3;
  let hit=Infinity;
  for(const mesh of meshes) {
    const p=mesh.positions,ii=mesh.indices;
    for(let i=0;i<ii.length;i+=3) {
      const a=3*ii[i]!, b=3*ii[i+1]!,c=3*ii[i+2]!;
      const au=p[a+u]!,av=p[a+v]!, bu=p[b+u]!-au,bv=p[b+v]!-av,cu=p[c+u]!-au,cv=p[c+v]!-av;
      const den=bu*cv-bv*cu; if(Math.abs(den)<1e-10)continue;
      const pu=origin[u]!-au,pv=origin[v]!-av;
      const s=(pu*cv-pv*cu)/den,t=(bu*pv-bv*pu)/den;
      if(s < -1e-7||t < -1e-7||s+t>1+1e-7)continue;
      const n=(p[a+axis]!+s*(p[b+axis]!-p[a+axis]!)+t*(p[c+axis]!-p[a+axis]!)-origin[axis])*sign;
      if(n>.00002)hit=Math.min(hit,n);
    }
  }
  return hit;
}

describe("MB2 west chamber in an Imperial belly socket",()=>{
  it("uses the original-scale bay with one open -Z attachment and traceable port/starboard identity",()=>{
    const west=levels[0]!, other=buildMb2EmbeddedHangar(0,"mb2Hangar.starboard");
    expect(mb2EmbeddedHangarSize.width).toBeCloseTo(42.8,8);
    expect(mb2EmbeddedHangarSize).toMatchObject({height:18.3,depth:45.1,openingWidth:30,openingHeight:12});
    expect(west.mouth).toMatchObject({at:[0,0,0],width:30,height:12,yaw:-Math.PI/2});
    const names=(meshes:readonly GalleryMesh[])=>new Set(meshes.flatMap(m=>m.surfaces!.map(s=>s.part)));
    const owners=names(west.meshes),strips=[...owners].filter(s=>s.includes(".hangar-strip.west.")&&s.endsWith(".lens"));
    expect(strips.length).toBe(5);
    expect([...owners].filter(s=>s.includes(".catwalk.deck.")).length).toBe(3);
    expect([...owners].filter(s=>s.includes(".cladding.") && s.endsWith(".hatch-header")).length).toBe(3);
    expect([...owners].some(s=>s.includes(".cargo.c0264."))).toBe(true);
    expect([...owners].some(s=>s.includes(".cargo.c0268."))).toBe(false); // original workroom, not the hangar
    for(const s of names(other.meshes))expect(owners.has(s)).toBe(false);
    expect(west.meshes[0]!.positions).toEqual(other.meshes[0]!.positions);
    expect(west.lights.map(l=>l.id)).toEqual([base+".light.main",base+".light.aperture"]);
    expect(west.lights[0]).toMatchObject({at:[0,15.8,20],range:65});
    expect(west.lights[0]!.intensity).toBeGreaterThan(600);
  });

  it.each([0,1,2] as const)("tier %s: an open approach, deep visible rear wall, floor and roof",lod=>{
    const room=levels[lod]!;
    for(const u of [-14.75,-10,-6,0,6,10,14.75])
      for(const h of [.3,1.65,5,8,11.75])
        expect(ray(room.meshes,[u,h,-.5],2),`blocked (${u},${h})`).toBeGreaterThan(5.5);
    // At 7 m flight height the source cargo, guarded walk and lamps are
    // all below the view. A painted mouth or a solid backplate at ten
    // metres would fail this independent depth witness.
    for(const u of [-8,-3,0,4,8]) {
      const d=ray(room.meshes,[u,7,-.5],2);expect(d).toBeGreaterThan(44);expect(d).toBeLessThan(46);
    }
    for(const d of [4,12,30,41]) {
      expect(ray(room.meshes,[0,1.65,d],1,-1)).toBeCloseTo(1.65,3);
      const roof=ray(room.meshes,[0,8,d],1);expect(roof).toBeGreaterThan(6);expect(roof).toBeLessThan(11);
    }
    for(const [u,h] of [[16.5,4],[-16.5,4],[0,13]]) {
      expect(ray(room.meshes,[u!,h!,-.5],2)).toBeLessThan(.64);
    }
  });

  it.each([0,1,2] as const)("tier %s: emits an actually round enclosure without closing the approach",lod=>{
    const room=levels[lod]!;
    const mesh=room.meshes.find(m=>m.material.endsWith("-refit-diffuser"))!;
    const ranges=mesh.surfaces!.filter(r=>r.part.endsWith(".mouth.glass-diffuser"));
    const corners=new Set<string>();
    for(const range of ranges)for(let i=range.firstIndex;i<range.firstIndex+range.indexCount;i++) {
      const a=3*mesh.indices[i]!,x=Math.abs(mesh.positions[a]!),h=mesh.positions[a+1]!;
      if(x>14.26&&x<14.96&&h>11.25&&h<11.97)corners.add(x.toFixed(5)+"/"+h.toFixed(5));
    }
    expect(corners.size).toBeGreaterThanOrEqual(lod===2?2:4);
    expect(mesh.emission).toBeGreaterThan(1.7);
    // Outer corner return is really opaquely blocked. Just below that
    // corner both renders and clearance volumes still have open air.
    expect(ray(room.meshes,[14.92,11.89,-.5],2)).toBeLessThan(1);
    expect(ray(room.meshes,[14.74,11.65,-.5],2)).toBeGreaterThan(5.5);
    const sideOptics=room.meshes.find(m=>m.material.endsWith("-refit-cheek-white"))!;
    expect(sideOptics?.frontFacesOnly).toBe(true);
    expect(sideOptics.surfaces!.filter(r=>r.part.endsWith(".opposite")).length).toBeGreaterThan(40);
    expect(sideOptics.surfaces!.filter(r=>r.part.endsWith(".opposite")).length).toBe(sideOptics.surfaces!.length/2);
    const guides=room.meshes.find(m=>m.material.endsWith("-refit-blue"))!;
    expect(guides.emission).toBeGreaterThan(.7);
    expect(guides.surfaces!.length).toBeGreaterThan(26);
  });

  it.each([0,1,2] as const)("tier %s: only upward finished panels receive real reflections",lod=>{
    const room=levels[lod]!;
    const reflective=room.meshes.filter(m=>m.planarReflection);
    expect(reflective).toHaveLength(lod===2?1:2);
    expect(reflective.flatMap(m=>m.surfaces!).length).toBe(lod===2?1:195);
    for(const mesh of reflective) {
      expect(mesh.planarReflection).toEqual({y:0,strength:.74});
      expect(mesh.opacity).toBeUndefined();
      expect(mesh.emission).toBeUndefined();
      expect(mesh.roughness).toBeLessThan(.32);
      expect(mesh.metallic).toBeGreaterThan(.50);
      expect(mesh.clearFinish).toBeUndefined(); // no analytic studio streak over the real wall
      for(let i=0;i<mesh.positions.length;i+=3) {
        expect(mesh.positions[i+1]).toBe(0);
        expect(mesh.normals?.[i+1]).toBeCloseTo(1,6);
      }
    }
  });

  it("builds separate channeled armor and tapered shoe geometry, not a painted wall",()=>{
    const w=new Structure();
    hangarWallDetail(w,{axis:2,sign:1,at:0},"structure.reference",0,5.6,17.5,0,0);
    const groups=w.draws();
    function vertices(fragment:string) {
      const out:Vec3[]=[];
      for(const m of groups) for(const r of m.surfaces!.filter(s=>s.part.includes(fragment)))
        for(let i=r.firstIndex;i<r.firstIndex+r.indexCount;i++) {
          const start=3*m.indices[i]!;
          out.push([m.positions[start]!,m.positions[start+1]!,m.positions[start+2]!]);
        }
      expect(out.length,fragment).toBeGreaterThan(0);
      return out;
    }
    const rim=vertices(".right.skin0.rim"),panel=vertices(".right.skin0.insert.");
    expect(Math.max(...rim.map(p=>p[2]))-Math.max(...panel.map(p=>p[2]))).toBeGreaterThan(.050);
    expect(new Set(panel.map(p=>p[1].toFixed(4))).size).toBe(4); // both sides of the actual narrow seam
    const lens=vertices(".boot.shoe-lens.lens"),tall=vertices(".light.lens0");
    expect(Math.max(...lens.map(p=>p[2]))-Math.min(...lens.map(p=>p[2]))).toBeGreaterThan(.35);
    expect(new Set(tall.map(p=>p[0].toFixed(4))).size).toBe(2); // one true plane for each cheek
    expect(vertices(".service1.cell0.rim").length).toBe(24);
    expect(vertices(".service1.cell0.crossbar").every(p=>p[1]>1.4 && p[1]<1.54)).toBe(true);
    expect(vertices(".service1.guide0").length).toBe(12);
  });

  it.each([0,1,2] as const)("tier %s: both cheeks shine, the front intercepts both sightlines",lod=>{
    const shell=new Structure(), optics=new Structure();
    hangarWallRib(shell,{axis:2,sign:1,at:0},"structure.reference",0,15.10,lod,optics);
    const bulbs=optics.draws()[0]!;
    const index=new GallerySurfaceIndex();
    for(const m of [...shell.draws(),bulbs])index.add(m);
    const ranges=bulbs.surfaces!;
    const sideCount=lod===0?6:lod===1?4:3;
    expect(ranges).toHaveLength(sideCount*2);
    expect(ranges.filter(r=>r.part.endsWith(".opposite"))).toHaveLength(sideCount);
    const samples=new Map<string,Vec3>();
    for(const r of ranges) {
      const positive=!r.part.endsWith(".opposite");
      // The centre of a real interior triangle, not the midpoint of a
      // rectangle known to contain empty corners at rounded ends.
      const k=r.firstIndex+Math.floor(r.indexCount/6)*3;
      const A=3*bulbs.indices[k]!,B=3*bulbs.indices[k+1]!,C=3*bulbs.indices[k+2]!;
      const p=bulbs.positions,n=bulbs.normals!;
      const target = ([0,1,2] as const).map(i=>(p[A+i]!+p[B+i]!+p[C+i]!)/3) as unknown as Vec3;
      expect(n[A]!*(positive?1:-1)).toBeGreaterThan(.97);
      samples.set(r.part,target);
    }
    function hit(eye:Vec3,target:Vec3) {
      const delta=target.map((n,i)=>n-eye[i]!), length=Math.hypot(...delta);
      return index.pick(eye,delta.map(n=>n/length) as unknown as Vec3,length+.012);
    }
    for(const [name,target] of samples) {
      const positive=!name.endsWith(".opposite"), opposite=positive?name+".opposite":name.slice(0,-".opposite".length);
      // Each camera must pick its own local optic, not the opposite
      // light or an emissive front effect. Both still have that geometry.
      const eye:Vec3=[positive?1.7:-1.7,target[1],target[2]];
      expect(hit(eye,target)?.part,name).toBe(name);
      const far=samples.get(opposite)!;
      expect(hit(eye,far)?.part,opposite).not.toBe(opposite);
      const face=hit([-.018,target[1],1.90],target);
      expect(face, name).toBeDefined();
      expect(face!.part).toMatch(/\.(front-insert|perimeter|intake[01])$/u);
      expect(samples.has(face!.part)).toBe(false);
    }
  });

  it("uses a straight cross-axis datum and a 90mm path gap at both real depth bends",()=>{
    const shell=new Structure(), optics=new Structure();
    hangarWallRib(shell,{axis:2,sign:1,at:0},"structure.reference",0,15.10,0,optics);
    const m=optics.draws()[0]!;
    function points(part:string):Vec3[] {
      const row=m.surfaces!.find(s=>s.part===part)!;
      expect(row,part).toBeDefined();
      return Array.from({length:row.indexCount},(_,i)=>{
        const k=3*m.indices[row.firstIndex+i]!;
        return [m.positions[k]!,m.positions[k+1]!,m.positions[k+2]!] as const;
      });
    }
    function shoulderGap(p:Vec3[],joint:Vec3,direction:readonly [number,number]) {
      const [y,z]=direction,k=Math.hypot(y,z);
      return Math.min(...p.map(v=>((v[1]-joint[1])*y+(v[2]-joint[2])*z)/k));
    }
    for(const sign of [-1,1] as const) {
      const suffix=sign<0?".opposite":"", a=.236*sign;
      const shoe=points("structure.reference.boot.shoe-lens.lens"+suffix);
      const stem=points("structure.reference.boot.stem-lens.lens"+suffix);
      const shaft=points("structure.reference.light.lower.lens"+suffix);
      // All three pieces share their SIDE plane; only depth changes.
      for(const p of [...shoe,...stem,...shaft])expect(p[0]).toBeCloseTo(a,6);
      const toe:Vec3=[a,1.08,.493-.1275], waist:Vec3=[a,2.43,.415-.1275];
      const joints=[
        [shoulderGap(shoe,toe,[-1.08,1.017-.493]),shoulderGap(stem,toe,[1.35,.415-.493])],
        [shoulderGap(stem,waist,[-1.35,.493-.415]),shoulderGap(shaft,waist,[5.48-2.43,.400-.415])],
      ];
      for(const [a,b] of joints){expect(a).toBeCloseTo(.045,4);expect(b).toBeCloseTo(.045,4);}
    }
  });

  it("keeps all grates, lights and hull contacts inside the assembly; LOD removes real triangles",()=>{
    const tri:number[]=[];
    for(const room of levels) {
      let count=0;
      for(const q of room.meshes) {
        expect(q.indices.length%3).toBe(0);
        expect(q.surfaces!.reduce((sum,r)=>sum+r.indexCount,0)).toBe(q.indices.length);
        count+=q.indices.length/3;
        let loD=Infinity,hiD=-Infinity,rad=0,loY=Infinity,hiY=-Infinity;
        for(let i=0;i<q.positions.length;i+=3){
          const x=q.positions[i]!,y=q.positions[i+1]!,z=q.positions[i+2]!;
          loD=Math.min(loD,z);hiD=Math.max(hiD,z);rad=Math.max(rad,Math.abs(x));loY=Math.min(loY,y);hiY=Math.max(hiY,y);
        }
        expect(loD).toBeGreaterThanOrEqual(-.001);expect(hiD).toBeLessThan(45.4);
        expect(rad).toBeLessThan(21.7);expect(loY).toBeGreaterThan(-.2);expect(hiY).toBeLessThan(18.5);
      }
      tri.push(count);expect(room.contact.length%9).toBe(0);
    }
    console.info("MB2 chamber triangles near/mid/far",tri);
    expect(tri[0]!).toBeGreaterThan(tri[1]!);expect(tri[1]!).toBeGreaterThan(tri[2]!);
    // Near keeps geometry for both recessed cheek wells/fittings;
    // the original Mid and Far caps remain intact.
    expect(tri[0]!).toBeLessThanOrEqual(17300);expect(tri[1]!).toBeLessThanOrEqual(8000);expect(tri[2]!).toBeLessThanOrEqual(3500);
    expect(Buffer.from(levels[2]!.contact.buffer).equals(Buffer.from(levels[0]!.contact.buffer))).toBe(true);

  });
  it("rejects unknown detail and invalid occurrence identities",()=>{
    expect(()=>buildMb2EmbeddedHangar(5 as 2,base)).toThrow();
    expect(()=>buildMb2EmbeddedHangar(0,"bad placement")).toThrow();
  });
});
