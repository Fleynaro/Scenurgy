import { expect, it } from "vitest";
import { openVectorGeneration, type Instance } from "@scenurgy/generation-pack";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera";
import { russiaWorldExamples } from "../../../apps/client/generation/russia-world-examples";
import { bladeGeometry, bladeRoots, groundOwners, MAX_BLADES, TILE } from "../../../apps/client/generation/blade-plan";
import { bladeField } from "../../../apps/client/generation/blade-field";


for (const winter of [false, true]) it("keeps admitted grass grounded across the two upper river houses: " + String(winter), async () => {
  const map = russiaWorldExamples.find(e => e.map.seed===23041 && !!e.map.context?.winter===winter)?.map;
  if (!map) throw Error("River town missing");
  const session = openVectorGeneration(map);
  for (const lod of [1,0,2] as const) {
    const items: Instance[] = [];
    for (const z of [-1,0]) {
      const data = await session.page({page:{x:2,z},lod});
      expect(data.issues).toEqual([]);
      items.push(...data.instances);
    }
    const sites=groundOwners(items);
    if (winter || lod===2) {
      expect(sites.length).toBe(0);
      continue;
    }
    expect(sites.length).toBeGreaterThanOrEqual(2);
    const entries = new Set<string>();
    let seams=0, stand=0, triangles=0,bytes=0;
    const unique = new Set<string>();
    // Keep a density histogram over the same native 4 × 4 metres from
    // the Standard camera. Count the short and tall culms separately so
    // replacing all variation by independent placement jitter will fail.
    const bins = new Map<string, number[]>();
    const near: number[] = [], open: number[] = [], hedge: number[] = [];
    // Same world area as the close Standard camera, straddling owner rows.
    for(let tx=35;tx<=37;tx++) for(let tz=-3;tz<=-1;tz++) {
      const roots=bladeRoots(sites,items,map.seed,tx,tz);
      const alternate=groundOwners([...items].reverse());
      expect(roots).toEqual(bladeRoots(alternate,items,map.seed,tx,tz));
      expect(roots.length*6).toBeLessThanOrEqual(MAX_BLADES);
      for(const root of roots) {
        const site=sites.find(s=>s.owner.id===root.owner);
        if(!site)throw Error("Missing admitted turf");
        const key=String(root.x)+":"+String(root.z);
        if(unique.has(key))throw Error("Duplicate seam root");
        unique.add(key);
        const dx=root.x-site.owner.at.x,dz=root.z-site.owner.at.z;
        const c=Math.cos(site.owner.yaw),s=Math.sin(site.owner.yaw);
        const x=c*dx-s*dz,z=s*dx+c*dz;
        const clearance = (rects: typeof site.beds) => Math.min(Infinity,
          ...rects.map(b=>Math.max(b.minX-x,x-b.maxX,b.minZ-z,z-b.maxZ)));
        const walk=clearance(site.walks),fence=clearance(site.fences);
        if (walk < .27) near.push(root.height);
        if (walk > .8 && fence < .42) hedge.push(root.height);
        if (walk > .8 && fence > 1.15) open.push(root.height);
        if (root.x>=291 && root.x<295 && root.z>=-13 && root.z< -9) {
          const bin = Math.floor(root.x)+":"+Math.floor(root.z);
          const zone = bins.get(bin) ?? [];
          zone.push(root.height);
          bins.set(bin,zone);
        }
        const match=site.beds.find(b=>x>b.minX&&x<b.maxX&&z>b.minZ+.13&&z<b.maxZ-.13);
        if(!match || Math.abs(match.y+site.owner.at.y-root.y)>1e-6)throw Error("Floating root");
        // If the safety disk crosses a property line require actual
        // co-planar, clear soil under the full outer circumference.
        if (x < match.minX+.13 || x > match.maxX-.13) {
          for(let i=0;i<32;i++) {
            const ax=root.x+.13*Math.cos(i*Math.PI/16), az=root.z+.13*Math.sin(i*Math.PI/16);
            const allowed=sites.some(s=>{
              const c=Math.cos(s.owner.yaw),sn=Math.sin(s.owner.yaw);
              const u=(ax-s.owner.at.x)*c-(az-s.owner.at.z)*sn;
              const v=(az-s.owner.at.z)*c+(ax-s.owner.at.x)*sn;
              return s.beds.some(b=>u>=b.minX&&u<=b.maxX&&v>=b.minZ&&v<=b.maxZ&&Math.abs(root.y-b.y-s.owner.at.y)<1e-6)
                && !s.avoid.some(b=>u>=b.minX&&u<=b.maxX&&v>=b.minZ&&v<=b.maxZ);
            });
            if (!allowed) throw Error("Sprouts cross an unverified gap");
          }
          seams++;
        }
        if(site.avoid.some(b=>x>b.minX-.13&&x<b.maxX+.13&&z>b.minZ-.13&&z<b.maxZ+.13))throw Error("Grass in building or hedge");
        if(Math.floor(root.x/TILE)!==tx||Math.floor(root.z/TILE)!==tz)throw Error("Owner escaped");
        entries.add(root.owner);
      }
      const g=bladeGeometry(roots,tx,tz);
      triangles+=g.indices.length/3*roots.length;
      for(const field of Object.values(g))bytes+=field.byteLength;
      stand+=roots.length;
      expect(g.indices.length).toBe(54);
      expect(g.transforms.length).toBe(roots.length*16);
      for(const [j,r] of roots.entries()){
        const i=j*16;
        if (Math.abs(Number(g.transforms[i+13])+ .002-r.y)>1e-5 || Number(g.transforms[i+5]) < .04)
          throw Error("Invalid blade height");
        if (Math.abs(Number(g.transforms[i+12])+tx*TILE-r.x)>1e-5 || Math.abs(Number(g.transforms[i+14])+tz*TILE-r.z)>1e-5)
          throw Error("Incorrect world rebase");
      }
      for(let i=0;i<g.positions.length;i+=15){
        if(Number(g.positions[i+7])<=0||Number(g.positions[i+13])<Number(g.positions[i+7])+.15)
          throw Error("Missing bent blade geometry");
      }
    }
    expect(entries.size).toBeGreaterThanOrEqual(2);
    expect(stand).toBeGreaterThan(300);
    expect(bytes).toBeLessThanOrEqual(9*(49152+1668));
    expect(seams).toBeGreaterThan(4);
    // A second admitted camera is by the real gate of the izba, south
    // of the previous nine-tile view. Its walks and fences are absent from
    // the first crop; do not count these extra tiles as one resident set.
    for (let tx=33;tx<=36;tx++) for (let tz=-1;tz<=2;tz++) {
      if(tx>=35 && tz<=-1) continue;
      const roots=bladeRoots(sites,items,map.seed,tx,tz);
      expect(roots.length*6).toBeLessThanOrEqual(MAX_BLADES);
      for (const root of roots) {
        const site=sites.find(s=>s.owner.id===root.owner);
        if(!site)throw Error("Missing admitted garden");
        const dx=root.x-site.owner.at.x,dz=root.z-site.owner.at.z;
        const c=Math.cos(site.owner.yaw),s=Math.sin(site.owner.yaw);
        const x=c*dx-s*dz,z=s*dx+c*dz;
        const clearance = (rects: typeof site.beds) => Math.min(Infinity,
          ...rects.map(b=>Math.max(b.minX-x,x-b.maxX,b.minZ-z,z-b.maxZ)));
        const walk=clearance(site.walks),fence=clearance(site.fences);
        if (walk < .13 || fence < .13) throw Error("Stem touches frontage");
        if (walk < .27) near.push(root.height);
        if (walk > .8 && fence < .42) hedge.push(root.height);
      }
    }
    const patches = [...bins.values()];
    const average = (a: number[]) => a.reduce((n,v)=>n+v,0)/a.length;
    const low = Math.min(...patches.map(a=>a.length));
    const high = Math.max(...patches.map(a=>a.length));
    const sparse = patches.filter(a=>a.length<9).length;
    const thick = patches.filter(a=>a.length>=22).length;
    const heights=patches.filter(a=>a.length>=5).map(average);
    console.log("Tussock",JSON.stringify({lod,plots:bins.size,low,high,sparse,thick,
      lowGrowth:Math.min(...heights),highGrowth:Math.max(...heights),
      mown:[near.length,average(near)],open:[open.length,average(open)],sheltered:[hedge.length,average(hedge)]}));
    expect(sparse).toBeGreaterThan(0);
    expect(thick).toBeGreaterThan(0);
    expect(Math.max(...heights)-Math.min(...heights)).toBeGreaterThan(.036);
    expect(near.length).toBeGreaterThan(4);
    expect(open.length).toBeGreaterThan(50);
    expect(average(near)).toBeLessThan(average(open)*.66);
    console.log("Grass",JSON.stringify({lod,stand,seams,triangles,bytes,homes:entries.size}));
    if (lod!==1)continue;
    const engine=new NullEngine();
    try {
      const scene=new Scene(engine);
      const camera=new FreeCamera("Walk",new Vector3(-25.2,7.11,-78.7),scene);
      let waiting=0;
      const view=bladeField(scene,"standard",undefined,n=>{waiting=n;});
      camera.getViewMatrix(true);
      const frame={map,instances:items,lod};
      const step=()=>{
        const before = new Set(scene.meshes);
        scene.onBeforeCameraRenderObservable.notifyObservers(camera);
        expect(scene.meshes.filter(m=>!before.has(m)).length).toBeLessThanOrEqual(2);
        expect(view.pending).toBe(waiting);
      };
      const update=()=>{
        let passes=0;
        do {
          step();
          if (++passes>96) throw Error("Blade upload failed to settle");
        } while(view.pending);
        return passes;
      };
      view.admit(frame,[320,64]);
      step();
      expect(view.pending).toBeGreaterThan(0);
      camera.position.x+=8;
      camera.getViewMatrix(true);
      step();
      camera.position.x-=8;
      camera.getViewMatrix(true);
      update();
      const meshes=scene.meshes.slice();
      expect(meshes.length).toBe(9);
      expect(new Set(meshes.map(m=>m.name)).size).toBe(9);
      const overlap=new Set(meshes);
      camera.position.x+=8;
      camera.getViewMatrix(true);
      update();
      expect(scene.meshes.filter(m=>overlap.has(m)).length).toBe(6);
      camera.position.x-=8;
      camera.getViewMatrix(true);
      update();
      meshes.splice(0,meshes.length,...scene.meshes);
      expect(meshes.length).toBeLessThanOrEqual(9);
      expect(meshes.every(m=>!m.isPickable&&!m.receiveShadows&&m.hasThinInstances)).toBe(true);
      update();
      view.quality("hd");
      update();
      expect(scene.meshes.every((m,i)=>m===meshes[i])).toBe(true);
      view.quality("eco");update();
      expect(scene.meshes.length).toBe(0);
      view.quality("standard");update();
      expect(scene.meshes.length).toBe(meshes.length);
      camera.position.y=170;
      camera.getViewMatrix(true);
      update();
      expect(scene.meshes.length).toBe(0);
    } finally {
      engine.dispose();
    }
  }
});
