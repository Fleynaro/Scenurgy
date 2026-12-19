import type {Draft,Level,V} from "@scenurgy/asset-sdk/skinned-mesh";
import {facePaint, type BrushCorner} from "@scenurgy/characters-deprecated-pack/kit";
import {basis,read} from "./atlas";
import {xyz} from "./anatomy";
import {partition} from "./partition";
import type {Portrait} from "./facial";

type Stroke=readonly [BrushCorner,BrushCorner,BrushCorner];

/** @param draft - Current performer. @param f - Current face.
 * Render the same brush path on a different triangle chart at each
 * distance. Sample post-morph positions, but retain *author-space*
 * brush coordinates, so marks flex with the face instead of swimming. */
export function cosmetics(draft:Draft,f:Portrait){
  if(f.p.facePaint==="none")return;
  const cache=new Map<Level,Stroke[]>();
  const corner=(id:number):BrushCorner=>{
    const [x,y]=xyz(basis(),id);
    return {uv:[100*x,(y-6.18)*100],at:f.shape.point(id),motion:f.actions(id)};
  };
  facePaint(draft,f,{
    centre([u,y]){
      const [x,h,z]:V=f.pos(f.skin(u,y));
      return [x,h,f.map.front(x,h)?.z??z];
    },
    triangles(level){
      const available=cache.get(level);
      if(available)return available;
      const rows:Stroke[]=[];
      const ids=partition(level).get("face")?.indices;
      if(!ids)throw Error("Missing Ara face patch");
      for(let k=0;k<ids.length;k+=3){
        const i=read(ids,k),j=read(ids,k+1),q=read(ids,k+2);
        const a=xyz(basis(),i),b=xyz(basis(),j),c=xyz(basis(),q);
        if(Math.max(a[1],b[1],c[1])<6.59||Math.min(a[1],b[1],c[1])>8.02)continue;
        if(Math.min(a[2],b[2],c[2])<0.48)continue;
        if((b[0]-a[0])*(c[1]-a[1])<=(c[0]-a[0])*(b[1]-a[1]))continue;
        rows.push([corner(i),corner(j),corner(q)]);
      }
      cache.set(level,rows);
      return rows;
    },
  });
}
