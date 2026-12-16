import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { type Metal, type Piece, type Put } from "../../shared/sheet-metal";
import type { HammerControls } from "./parameters";
import type { Finish, Role } from "./identity";

type Writer = Metal<HammerControls, Finish>;
type Part = Piece<HammerControls,Role,Finish>;
type Skin = readonly [z:number,cy:number,halfBeam:number,halfHeight:number];

const sides=[-1,1] as const;
/** @param m - Current surface writer. @param stations - Increasing axial positions, deck centre,
 * half beam and half height in design metres. A fixed 22% bevel leaves a clear enclosed cross
 * section and keeps distinct facing plates at all LODs, including narrow central stock. */
function swept(m:Writer, stations:readonly Skin[]) {
  const unit = [[0.78,1],[-0.78,1],[-1,0.78],[-1,-0.78],[-0.78,-1],[0.78,-1],[1,-0.78],[1,0.78]] as const;
  const ring = ([z,y0,w,h]:Skin) => unit.map(([x,y]):Vec3=>[x*w,y0+y*h,z]);
  const rings=stations.map(ring);
  for(let i=0;i+1<rings.length;i++){
    const a=rings[i]!,b=rings[i+1]!;
    for(let j=0;j<unit.length;j++){
      const k=(j+1)%unit.length;
      const [ax,ay]=unit[j]!,[bx,by]=unit[k]!;
      m.sheet([ax+bx,ay+by,0],a[j]!,a[k]!,b[k]!,b[j]!);
    }
  }
  for(const [r,d,station] of [[rings[0]!,-1,stations[0]!],[rings.at(-1)!,1,stations.at(-1)!]] as const)
    for(let j=0;j<unit.length;j++)
      m.sheet([0,0,d],[0,station[1],station[0]],r[j]!,r[(j+1)%unit.length]!);
}

/** Smooth asymmetric taper for engineering shells. The two welded rims stay
 * explicit geometry; only the curved panels between them share normals.
 * A clamped end ridge prevents an open strip after dropping fine rings. */
function shell(m:Writer, stations:readonly Skin[], n:number) {
  const arc=(j:number)=>Math.PI*2*j/n;
  const point=([z,y,w,h]:Skin,j:number):Vec3=>[w*Math.cos(arc(j)),y+h*Math.sin(arc(j)),z];
  const normal=(k:number,j:number):Vec3=>{
    const r=stations[k]!,a=stations[Math.max(0,k-1)]!,b=stations[Math.min(k+1,stations.length-1)]!;
    const c=Math.cos(arc(j)),s=Math.sin(arc(j)),d=b[0]-a[0];
    const x=c/r[2], y=s/r[3];
    return [x,y,-(x*c*(b[2]-a[2])+y*(b[1]-a[1]+s*(b[3]-a[3])))/d];
  };
  for(let k=1;k<stations.length;k++){
    const a=stations[k-1]!,b=stations[k]!;
    for(let j=0;j<n;j++){
      const corners=[point(a,j),point(a,j+1),point(b,j+1),point(b,j)] as const;
      const ax=arc(j+.5);
      m.sheet([Math.cos(ax),Math.sin(ax),0],...corners,
        v=>v===corners[0]?normal(k-1,j):v===corners[1]?normal(k-1,j+1):v===corners[2]?normal(k,j+1):normal(k,j));
    }
  }
  for(const [r,dir] of [[stations[0]!,-1],[stations.at(-1)!,1]] as const)
    for(let j=0;j<n;j++)m.sheet([0,0,dir],[0,r[1],r[0]],point(r,j),point(r,j+1));
}

/** @param p - Checked shape controls. @param quality - Near curved geometry setting.
 * @returns Fixed body IDs and lazy surface stock from original concept-art contours. */
export function drawing(p:HammerControls,quality:GalleryGeometryQuality="standard"){
  const list:Part[]=[];
  const put:Put<HammerControls,Role,Finish>=(name,role,parent,centre,coat,draw,through=2)=>list.push({name,role,parent,centre,coat,draw,through});
  const y=p.jaw, g=p.jawGap, width=p.bodyBeam, radius=p.radius;
  // Industrial spine. Along its full length the repeated cowlings and the
  // recessed seams share a common radius function, not floating strips.
  const rAt=(z:number)=>width*(.9-.19*(z+30)/58);
  put("spar","spar",undefined,[0,0,0],"structure",m=>{
    m.tube([0,0,-39],[0,0,35],rAt(-39),rAt(35),m.n(56,30,15));
    m.tube([0,0,31],[0,0,39],rAt(31)+.8,rAt(39)+1,m.n(56,30,15));
  });
  // Split vertically, not fore/aft. Each station defines two ivory cheeks, a narrow
  // inset centre channel, and a rounded transition toward the neck at the back.
  type Section=readonly [elevation:number,beam:number,back:number,front:number];
  const rows:readonly Section[]=[
    [-20.5,4.2,39,48.5],[-19.9,4.65,38.4,49.2],[-16.2,5.3,37.4,51],
    [-11,6.25,36,53.25],[-6,7.24,35.4,55.25],[-4.9,7.65,35.3,56],
    [-2,8.38,34.9,57.6],[-.32,8.44,34.8,57.92],[.22,8.23,35,56.8],
    [1.57,8.23,35,56.8],[2.11,8.44,34.8,57.92],[4.32,8.1,35.2,57.2],
    [5.35,7.7,35.5,56.26],[8.55,7.02,36,55.3],[9.37,6.9,36.1,54.73],
    [13.9,6.15,37.3,53.7],[19.35,5.35,38.7,51.8],
    [23.17,4.75,39.8,50.38],[24.1,4.28,40.15,49.52]
  ];
  const sectionAt=(v:number):Section=>{
    const j=rows.findIndex(r=>r[0]>=v);
    if(j<0)return rows[rows.length-1]!;
    if(!j)return rows[0]!;
    const a=rows[j-1]!,b=rows[j]!,f=(v-a[0])/(b[0]-a[0]);
    const mix=(k:1|2|3)=>a[k]*(1-f)+b[k]*f;
    return [v,mix(1),mix(2),mix(3)];
  };
  const inner=g*.39;
  // The central backing sits 0.65 m below both cheeks. Join the rear part
  // of the shell at x=0 but keep the service trench visible all the way up.
  put("bow","bow","spar",[0,1,36],"enamel",m=>swept(m,[
    [23,0,4.8,5.1],[30,.5,6.5,7],[36,1,7.7,8.0],[40,1,7.8,8.25]
  ]));
  put("bridge","bridge","bow",[0,0,50],"dark",m=>{
    for(let j=1;j<rows.length;j++){
      const a=rows[j-1]!,b=rows[j]!;
      const q=(r:Section,d:number,fore:boolean):Vec3=>[d*inner*1.18,y*r[0],fore?r[3]-.72:r[2]+.5];
      m.sheet([0,0,1],q(a,-1,true),q(a,1,true),q(b,1,true),q(b,-1,true));
      m.sheet([0,0,-1],q(a,-1,false),q(a,1,false),q(b,1,false),q(b,-1,false));
    }
    for(const r of [rows[0]!,rows.at(-1)!]){
      const h=r[0]*y;
      m.box([0,h-Math.sign(h)*.32, (r[2]+r[3])*.5],[inner*2.10,.65,r[3]-r[2]-1.1]);
    }
    m.box([0,.87*y,54.63],[13.1,1.54*y,3.64]);
  });
  put("bridge.windows","window","bridge",[0,.87*y,56.5],"structure",m=>{
    for(const d of sides)for(let j=0;j<4;j++)
      m.box([d*(.86+j*1.57),.9*y,56.59],[.10,1.46*y,.34]);
  });
  // Hand-built vent stacks, connectors and narrow illuminated slots sit in the
  // centre trench without sealing the large viewport across the waist.
  put("bow.channels","conduit","bridge",[0,1,52],"structure",m=>{
    for(let j=0;j<m.n(32,19,8);j++){
      const v=-19+j*41/(m.n(32,19,8)-1);
      if(Math.abs(v-.9)<2.5||Math.abs(v-11)<.7)continue;
      const z=sectionAt(v)[3];
      m.box([inner*(j%2?-.24:.24),v*y,z-.66],[inner*(.79+j%3*.18),(.38+j%3*.13)*y,.5]);
      if(j%3===0)m.tube([0,v*y,z-.76],[0,v*y,z-.28],.38,.35,m.n(16,10,6));
    }
  });
  for(const d of sides){
    const side=d<0?"port":"starboard";
    const pt=(r:Section,k:number):Vec3=>{
      const [v,w,b,f]=r;
      const contour:readonly (readonly [number,number])[]=[
        [0,b],[w*.58,b],[w*.91,b+1.35],[w,b+3],[w,f-2.1],[w*.93,f-.76],[w*.72,f],[inner,f],[inner,f-1.25],[0,f-1.25]
      ];
      const [x,z]=contour[k]!;
      return [d*x,v*y,z];
    };
    const owner=side+".jaw";
    put(owner,"keel","bow",[d*(g+2.3),1,48],"enamel",m=>{
      const outward:Vec3[]=[[0,0,-1],[d,0,-1],[d,0,-1],[d,0,0],[d,0,1],[d,0,1],[0,0,1],[-d,0,0],[0,0,1]];
      for(let j=1;j<rows.length;j++){
        const a=rows[j-1]!,b=rows[j]!;
        for(let k=0;k<outward.length;k++)
          m.sheet(outward[k]!,pt(a,k),pt(a,k+1),pt(b,k+1),pt(b,k));
      }
      for(const r of [rows[0]!,rows.at(-1)!]){
        const c:Vec3=[d*r[1]*.46,r[0]*y,(r[2]+r[3])*.5];
        for(let k=0;k<10;k++)m.sheet([0,r[0],0],c,pt(r,k),pt(r,(k+1)%10));
      }
    });
    // Panels follow both taper and slope, rather than standing proud in air.
    function patch(m:Writer,k:number,v:number,w:number,u:number,t:number,h:number) {
      const point=(q:number,s:number):Vec3=>{
        const r=sectionAt(q),a=pt(r,k),b=pt(r,k+1);
        return [a[0]+(b[0]-a[0])*s+(k<=5?d*h:0),q*y,a[2]+(b[2]-a[2])*s+(k>=4?h:0)];
      };
      m.sheet([k<6?d:0,0,k>3?1:0],point(v,u),point(v,t),point(w,t),point(w,u));
    }
    for(const tone of ["stripe","structure","dark"] as const)
      put(owner+"."+tone,"panel",owner,[d*4,1,48],tone,m=>{
        for(let j=1;j<rows.length;j++){
          const low=rows[j-1]![0]+.036,high=rows[j]![0]-.036;
          if(tone==="dark"){
            if(j===9){for(const k of [3,4,5,6])patch(m,k,low,high,0,1,.17)}
            else if(m.level!==2)for(const k of [3,4,5,6])patch(m,k,low,low+.046,0,1,.045);
          }else if(tone==="stripe"&&j!==9){
            patch(m,6,low,high,j<6||j>14?.36:.04,.93,.027);
            if(j>4&&j<14){patch(m,5,low,high,.01,.96,.04);patch(m,4,low,high,.02,.95,.04)}
            if([6,7,10,11,13].includes(j))patch(m,3,low,high,.57,.96,.04);
          }else if(tone==="structure"&&j!==9){
            if(j===14||j===8||j===12)for(const k of [3,4,5,6])patch(m,k,low,high,0,1,.055);
            else if(m.level===0){patch(m,3,low,high,.72,.735,.064);patch(m,6,low,high,.28,.30,.06)}
          }
        }
      });
    const dock=[d*7.3,0,39] as const;
    put(side+".dock","panel","bow",dock,"enamel",m=>{
      m.tube([d*6.1,0,39],[d*10.22,0,39],4.58,4.09,m.n(46,30,14),false);
      m.ring([d*10.22,0,39],[0,d,0],[0,0,1],4.09,3.65,m.n(46,30,14));
    });
    put(side+".dock.well","panel",side+".dock",dock,"dark",m=>{
      m.ring([d*10,0,39],[0,d,0],[0,0,1],3.91,0,m.n(36,18,12));
    });
    put(side+".dock.ribs","rib",side+".dock",dock,"structure",m=>{
      const n=m.n(17,12,6);
      for(let k=0;k<n;k++)m.ring([d*10.12,0,39],[0,d,0],[0,0,1],3.75,2.11,3,k*6.283/n,6.04/n);
      m.tube([d*9.91,0,39],[d*10.61,0,39],1.9,1.6,n);
    });
    // No repeated checkerboard. A withdrawn insulated race connects different
    // families: access covers, paired coolant bends, ceramic separators, and
    // switch housings. Change positions at both ends so no bay mechanically
    // repeats. Keep the opening and one signature bank even at Far.
    const reach=width*.98,face=reach+.46;
    const offsets=d===1?[-19,-8,4.1,19,28]:[-18,-5.2,8.1,19.7,29];
    put(side+".trunk","conduit","spar",[d*width,0,4],"dark",m=>{
      m.box([d*reach,-.08,2],[1.10,3.48,51.2]);
      for(const [cy,tr] of [[1.86,.48],[-1.53,.37]] as const){
        m.box([d*face,cy,2],[.68,tr,52.8]);
        m.box([d*(face+.48),cy-.20,1.92],[.48,.19,53.4]);
      }
      if(m.level!==2)m.tube([d*(face+.53),.47,-22],[d*(face+.53),.47,27],.15,.11,m.n(12,8,5));
    });
    put(side+".trunk.machinery","panel","spar",[d*width,.8,2],"structure",m=>{
      const n=m.n(20,11,7);
      // Broad beginning terminates in two sleeves with a narrow gap, not a dead-end rail.
      for(const [cy,z,l,r] of [[-.45,-21,7,.54],[.39,-19.3,5.5,.37],[.25,22.0,8,.39],[.91,24.6,4.3,.23]] as const){
        const x=d*(face+.68);
        m.tube([x,cy,z],[x,cy,z+l],r,r*.82,n);
        m.tube([x,cy,z+.45],[x,cy,z+1.09],r*1.31,r*1.28,n);
        if(m.level!==2)m.tube([x,cy,z+l-.33],[x,cy,z+l],r*1.44,r*1.44,n);
      }
      for(const [i,z] of offsets.entries()){
        const cy=[.13,-.15,-.51,.32,-.22][i]!;
        m.box([d*(face+.31),cy,z],[.79,[2.33,2.90,1.63,1.61,2.39][i]!,[.93,2.4,3.03,1.12,1.11][i]!]);
        if(i%2===0)m.box([d*(face+.74),cy+.67,z+.88],[.47,.31,1.62]);
        if(m.level===0&&i%2!==0)
          for(let v=0;v<3;v++)m.tube([d*(face+.74),cy-.51+.35*v,z-1],[d*(face+.74),cy-.51+.35*v,z+.8],.09,.09,6);
      }
    });
    put(side+".trunk.cladding","panel","spar",[d*width,-1,2],"enamel",m=>{
      // The material panel length follows segment use; one long hatch, an
      // exposed recess, then smaller switch covers and a forward ledge.
      for(const [z,l,cy] of [[-15,4.2,-.77],[-2.3,6.48,-1.09],[13.67,2.02,-.37],[18.1,3.1,-.05],[30.2,3.55,.83]] as const){
        m.box([d*(face+.82),cy,z],[.39,.91,l],-.18);
        if(m.level!==2)m.box([d*(face+1.03),cy+.22,z],[.21,.17,l*.76],-.18);
      }
    });
    put(side+".trunk.crossovers","conduit","spar",[d*width,0,2],"conduit",m=>{
      for(const [z,cy,r] of [[-12.8,-.75,.15],[2.8,-.80,.2],[8.5,.94,.11],[14.9,-.28,.26],[23.6,-.58,.14]] as const){
        const a=d*(face+.75),n=m.n(12,8,5);
        m.tube([a,cy,z-1.22],[a,cy,z],r,r,n);
        m.tube([a,cy,z-.02],[a,cy+.46,z+.38],r,r,n);
        m.tube([a,cy+.43,z+.35],[a,cy+.43,z+1.2],r,r*.78,n);
      }
    },1);
    put(side+".outrigger","rib","spar",[d*p.truss*.58,-1.3,-32],"enamel",m=>{
      m.tube([d*3,0,-24],[d*p.truss,-3.1,-38],3.54,3.10,m.n(26,15,8));
      for(const k of [-1,1]){
        m.sheet([0,k,0],[d*3,1.99*k,-29],[d*p.truss,-3.1+2.2*k,-37],[d*p.truss,-3.1+1.6*k,-46],[d*4,-3+1.3*k,-40]);
      }
    });
    // Outboard tapered vertical fins and their rings make a distinct cross section at the stern.
    put(side+".fin","panel","spar",[d*p.truss,-3.1,-44],"enamel",m=>{
      for(const h of [-1,1]){
        const x=d*p.truss;
        m.tube([x,-3.1+h*1.5,-43],[x,-3.1+h*4.20,-43],4.25,4.39,m.n(27,18,9),false);
        m.tube([x,-3.1+h*4.20,-43],[x,-3.1+h*6.96,-43],4.39,3.51,m.n(27,18,9),false);
        m.tube([x,-3.1+h*6.96,-43],[x,-3.1+h*8.35,-43],3.51,2.73,m.n(27,18,9));
      }
    });
    put(side+".fin.crown","panel","spar",[d*p.truss,-3.1,-44],"stripe",m=>{
      for(const h of [-1,1]){
        const x=d*p.truss;
        m.tube([x,-3.1+h*6.92,-43],[x,-3.1+h*7.61,-43],3.56,3.28,m.n(27,18,9),false);
      }
    },1);
  }
  // The reference rear is an exposed sandwich. A shallow rounded dorsal
  // pack and a longer ventral skeg hug the axial neck, with negative space
  // between the outer drive units. Do not extend one solid block out to
  // the sides: it would hide the space separating those individual drums.
  const deck:readonly Skin[]=[
    [-46,4.55,3.39,2.41],[-43,5.24,5.76,4.37],[-40,5.44,6.81,5.17],
    [-36,5.35,7.23,5.51],[-30,4.93,6.86,5.42],[-24,4.17,5.56,4.99],
    [-19,3.62,4.13,3.94],[-16,3.29,2.88,2.94],
  ];
  const keel:readonly Skin[]=[
    [-47,-5.30,2.72,3.76],[-44,-6.31,3.83,4.78],[-38,-7.29,4.69,5.12],
    [-34,-8.15,5.04,5.44],[-28,-8.17,4.49,5.06],[-22,-7.62,3.67,4.63],
    [-17,-5.36,3.23,3.52],[-12,-3.69,2.28,2.32],
  ];
  put("stern.deck","stern","spar",[0,4,-33],"enamel",m=>shell(m,deck,m.n(quality==="ultra"?44:32,15,12)));
  put("stern.keel","rib","spar",[0,-7,-29],"enamel",m=>shell(m,keel,m.n(quality==="ultra"?42:30,14,12)));
  put("stern.cowl.strakes","panel","stern.deck",[0,7,-32],"enamel",m=>{
    const shift=.16;
    // Long overlapping shingles. Interpolate the local ellipse for each
    // piece, not a lifted, flat rectangle. The mill lip stays close to
    // the drawn hull instead of covering an aperture.
    function sheetOn(rows:readonly Skin[],z:number):Skin{
      const i=rows.findIndex(row=>row[0]>=z);
      const a=rows[Math.max(0,i-1)]!,b=rows[i]!;
      const t=b[0]===a[0]?0:(z-a[0])/(b[0]-a[0]);
      const lerp=(k:1|2|3)=>a[k]+t*(b[k]-a[k]);
      return [z,lerp(1),lerp(2)+shift,lerp(3)+shift];
    }
    for(const [rows,flange] of [[deck,1],[keel,-1]] as const){
      for(const [i,delta] of [0,1,2].entries()){
        if(i===2&&m.level!==0)continue;
        const z1=(flange>0?-44.3:-44.6)+9.5*delta;
        const z2=z1+5.3+(i%3)*.95;
        const n=m.n(13,5,5);
        for(const s of sides)for(let k=0;k<n;k++){
          const c=(flange>0?.20:.28)+k/n*1.13+(.04*i);
          const dd=c+1.126/n;
          const pt=(phi:number,z:number):Vec3=>{
            const [u,y,w,h]=sheetOn(rows,z);
            return [s*w*Math.cos(phi),y+flange*h*Math.sin(phi),u];
          };
          const stop=z2-i*.11;
          const cuts=[z1,...rows.map(r=>r[0]).filter(z=>z>z1&&z<stop),stop];
          for(let b=1;b<cuts.length;b++){
            const a=cuts[b-1]!,z=cuts[b]!;
            m.sheet([s*Math.cos(c),flange*Math.sin(c),0],pt(c,a),pt(dd,a),pt(dd,z),pt(c,z));
          }
        }
      }
    }
  });
  put("stern.grilles","rib","stern.keel",[0,-6.2,-40],"structure",m=>{
    const n=m.n(quality==="ultra"?40:30,12,12);
    m.ring([0,-6.55,-47.00],[0,1,0],[1,0,0],2.96,1.98,n);
    m.tube([0,-6.55,-46.91],[0,-6.55,-43.84],2.63,3.15,n,false);
    m.ring([0,-6.55,-46.78],[0,1,0],[1,0,0],2.44,0,n);
    for(const d of sides){
      for(let k=0;k<m.n(8,5,2);k++){
        const z=-33.7+k*1.16;
        m.box([d*4.95,-7.77,z],[.29,.34,.56]);
      }
      m.tube([d*5.55,3.95,-35.3],[d*6.35,3.27,-27.27],.66,.46,m.n(19,11,7));
    }
  });
  put("stern.cowls","panel","stern.deck",[0,8,-30],"conduit",m=>{
    const n=m.n(27,17,10);
    m.tube([0,9.58,-33.87],[0,11.78,-33.87],2.88,2.30,n);
    m.tube([0,11.78,-33.87],[0,12.3,-33.87],2.39,1.51,n);
    for(const d of sides){
      m.tube([d*2.48,7.71,-21.82],[d*3.22,8.74,-30.31],.49,.69,m.n(16,10,5));
      m.box([d*4.06,9.11,-35.40],[1.13,.84,2.78]);
      m.box([d*4.38,2.45,-43.7],[.41,.61,4.61]);
    }
  });
  put("stern.identification","panel","stern.deck",[0,7,-28],"stripe",m=>{
    // Just two broken colour swatches on hardware and a small upper collar.
    // No broad symmetric gold grids on the entire engineering block.
    for(const d of sides){
      m.box([d*4.06,9.58,-35.75],[.51,.15,1.84]);
      m.box([d*4.61,2.5,-43.48],[.14,.32,2.19]);
    }
    m.tube([0,10.63,-33.87],[0,10.95,-33.87],2.69,2.62,m.n(27,17,10),false);
  },1);
  for(let i=0;i<p.bands;i++){
    const stride=49/p.bands, z=-21+i*stride;
    const r=rAt(z);
    put("cargo.collar."+i,"rim","spar",[0,0,z],i===p.bands-1?"stripe":"enamel",m=>{
      const a=z+.28,b=z+stride-.29;
      m.tube([0,0,a],[0,0,b],rAt(a)+.48,rAt(b)+.48,m.n(48,26,12));
      m.tube([0,0,b-.32],[0,0,b],rAt(b)+.65,rAt(b)+.63,m.n(48,26,12),false);
    });
    put("cargo.shroud."+i,"panel","spar",[0,r,z],"enamel",m=>{
      const n=m.n(18,10,6);
      for(let k=0;k<n;k++){
        const a=k*6.283185/n+.015,b=(k+1)*6.283185/n-.015;
        const h=.63+((2*i+k*5)%4)*.15;
        const pt=(u:number,t:number):Vec3=>[(rAt(u)+h)*Math.cos(t),(rAt(u)+h)*Math.sin(t),u];
        const first=z+.7+(k%3)*.3,last=z+stride-.87;
        m.sheet([Math.cos(a),Math.sin(a),0],pt(first,a),pt(first,b),pt(last,b),pt(last,a));
      }
    },1);
    put("cargo.lock."+i,"panel","spar",[0,r,z],"stripe",m=>{
      for(const d of sides){
        if(i%3===1&&d===-1)continue;
        const a:Vec3=[d*r*.65,r*.69,z+stride*(.33+(i%3)*.15)];
        m.tube(a,[d*(r+.76)*.73,(r+.87)*.78,a[2]],1.12+(i%3)*.17,.86+(i%3)*.13,m.n(16,9,5));
      }
    },1);
  }
  const drives:readonly Vec3[]=[[-p.truss,-3.1,-38],[0,7.2,-39],[p.truss,-3.1,-38]];
  for(const [i,[x,cy,z]] of drives.entries()){
    const key="drive."+i, collar:Vec3=[x,cy,z-1.8], edge:Vec3=[x,cy,-58];
    const r=radius*(i===1?1.10:1);
    put(key,"drive","spar",[x,cy,z],"enamel",m=>{
      m.tube([x,cy,z+5],collar,r*0.70,r,m.n(quality==="ultra"?44:30,18,10));
      m.tube(collar,[x,cy,-50],r,r*0.90,m.n(quality==="ultra"?44:30,18,10),false);
      m.tube([x,cy,-50],edge,r*0.90,r,m.n(quality==="ultra"?44:30,18,10),false);
    });
    put(key+".liner","conduit",key,edge,"dark",m=>{
      const n=m.n(40,18,12);
      m.tube(edge,[x,cy,-55.93],r*.81,r*.6,n,false);
      m.ring([x,cy,-55.94],[0,1,0],[1,0,0],r*.78,0,n);
      m.ring([x,cy,z+5.08],[1,0,0],[0,1,0],r*.66,0,n);
    });
    put(key+".ribs","rib",key,edge,"conduit",m=>{
      const n=m.n(26,16,9);
      for (let k=0;k<n;k++){
        const phi=k*6.283185/n;
        m.ring([x,cy,-57.5],[0,1,0],[1,0,0],r*.82,r*.63,2,phi,1.97/n);
      }
      for(const [u,f] of [[-50,.955],[-55,1.03],[-57.3,1.04],[-39,1.025]] as const)
        m.tube([x,cy,u],[x,cy,u-.42],r*f,r*f,n,false);
    },1);
    put(key+".tabs","panel",key,edge,"stripe",m=>{
      const n=m.n(15,9,6);
      for(let k=0;k<n;k++){
        const point=(a:number,u:number,t:number):Vec3=>[x+r*t*Math.cos(a),cy+r*t*Math.sin(a),u];
        const a=k*6.283185/n,b=(k+.83)*6.283185/n;
        m.sheet([Math.cos(a),Math.sin(a),0],point(a,-49.72,.98),point(b,-49.72,.98),point(b,-53.4,1.02),point(a,-53.4,1.02));
      }
    },1);
    put(key+".lip","rim",key,edge,"structure",m=>
      m.ring(edge,[0,1,0],[1,0,0],r,r*0.78,m.n(36,20,11)));
    put(key+".emitter","exhaust",key,[x,cy,-56.1],"glow",m=>
      m.ring([x,cy,-56.1],[0,1,0],[1,0,0],r*0.535,r*0.03,m.n(36,20,11)));
  }
  return list;
}
