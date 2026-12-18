import type {Survey,XZ,XYZ,Ink} from "../../../../../construction/observed-model";

/** Low foliage closes the road-facing understorey under the taller crowns.
 * These are density envelopes (not individual surveyed bushes); a coherent
 * irregular skirt meets the terrain, with leaf clusters only at walking LOD. */
export function drawUndergrowth(sv:Survey,en:(s:number,d:number)=>XZ){
 const sin=Math.sin,tau=Math.PI*2;
 const f=(i:number)=>{const a=sin(i*132.387+1.178)*45237.012;return a-Math.floor(a);};
 const at=(s:number,d:number,y:number):XYZ=>{const [x,z]=en(s,d);return [x,y,z];};
 const sides=sv.lod==="near"?7:sv.lod==="mid"?6:5;
 const rows=sv.lod==="far"?11:19;
 for(let i=0;i<rows;i++){
   const k=i/(rows-1),s=11.2+k*22.2,edge=Math.sin(Math.PI*k),d=7.6+1.8*edge+.36*sin(i*1.6);
   const length=1.35+.65*edge,width=1.23+1.58*edge,h=.56+1.95*edge+f(i)*.67;
   const layers=[0,.18,.56,.81],radius=[.68,1,.93,.58],rings:XYZ[][]=[];
   const ink:Ink=i%5===1?"canopyOlive":"canopyCool";
   for(let j=0;j<layers.length;j++){
    const ring:XYZ[]=[];
    for(let n=0;n<sides;n++){
     const a=n*tau/sides+.35*f(i+50)+.13*j,rr=radius[j]!*(.87+.22*f(i*70+n*5+j));
     ring.push(at(s+Math.cos(a)*length*rr,d+sin(a)*width*rr,j===0?.025:h*(layers[j]!+.08*f(n+i+j))));
    }rings.push(ring);
   }
   const part="kondratovo.ne.earthEdge.thicketLow";
   for(let j=0;j<3;j++)for(let n=0;n<sides;n++){
    const a=rings[j]![n]!,b=rings[j]![(n+1)%sides]!,c=rings[j+1]![(n+1)%sides]!,v=rings[j+1]![n]!;
    const core=at(s,d,0),outside:XYZ=[(a[0]+b[0])/2-core[0],.25,(a[2]+b[2])/2-core[2]];
    sv.tri(part,"observedUnderstorey",ink,a,b,c,outside);sv.tri(part,"observedUnderstorey",ink,a,c,v,outside);
   }
   const top=at(s+.17*sin(i),d,h);for(let n=0;n<sides;n++)sv.tri(part,"observedUnderstorey",ink,rings[3]![n]!,rings[3]![(n+1)%sides]!,top,[0,1,0]);
 }
 // Tapered grass and twig clusters soften the step from damp soil to shrubs.
 const count=sv.lod==="near"?205:sv.lod==="mid"?70:0;
 for(let i=0;i<count;i++){
  const s=8.5+f(i*19+.6)*26.2,fade=Math.sin(Math.PI*(s-8.5)/26.2),d=6.2+f(i*19+2.3)*2.65;
  const h=(.13+.39*f(i*19+1))*fade+.095,ink:Ink=i%4?"canopyOlive":"vergeAutumnLeaf";
  for(let j=0;j<3;j++){
   const a=f(i*19+4+j)*tau,co=Math.cos(a),si=sin(a),w=.028+.032*f(i+j),dx=.12*co,dz=.12*si;
   const p=at(s+dx-w*si,d+dz+w*co,.025),q=at(s+dx+w*si,d+dz-w*co,.025),r=at(s+1.8*dx,d+1.8*dz,h*(.78+.22*f(i+j+30)));
   sv.tri("kondratovo.ne.earthEdge.thicketGrass","roadsideHerbage",ink,p,q,r,[co,.35,si]);
  }
 }
}
