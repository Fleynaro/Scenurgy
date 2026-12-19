/** Shared data-only wardrobe photography. The renderer must use the real
 * Models assembler and the actual source-tagged provider for every ID.
 * No generated file, external URL or camera-driven scaling is accepted. */
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { readReviewPlan } from "../provider-fixtures/asset-review-plan.mjs";

const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const safe = id => typeof id === "string" && /^[a-z0-9][a-z0-9-]{0,70}$/u.test(id);

/** @param matrix - The same measured figures used by the geometry tests.
 * @param offset - First distinct outfit, in source-list order.
 * @param take - Maximum number of distinct outfits in this render batch.
 * @returns Frame plans, exact equip instructions, and item→file ownership.
 * A complete outfit need only be captured once. Two garments drawn in that
 * one photo can cite the same hash; they must never claim different poses.
 */
export function wardrobeViews(matrix,offset=0,take=Infinity) {
 const {figures,render,camera,base,sheets}=matrix;
 const {pack,model,lod,quality,light,clip,phase}=render;
 if(figures.length!==6 || !sheets.length || !Number.isInteger(offset)||offset<0 ||
   (take!==Infinity && (!Number.isInteger(take)||take<1)) ||
   ![...figures,...sheets].every(row=>safe(row.id)) ||
   new Set(figures.map(f=>f.id)).size!==6 || new Set(sheets.map(s=>s.id)).size!==sheets.length ||
   !equal(render,{pack:"characters",model:"human",lod:"near",quality:"hd",light:"studio",clip:"idle",phase:0.24}))
   throw Error("Expected six named adults and an idle Ara matrix");
 const known=new Set(sheets.map(s=>"wardrobe."+s.id));
 const groups=new Map();
 for(const sheet of sheets){
   const {id,ids}=sheet;
   if(!ids.includes("wardrobe."+id)||new Set(ids).size!==ids.length||!ids.every(i=>known.has(i)))
     throw Error("Invalid review outfit for "+id);
   const signature=JSON.stringify(ids);
   const group=groups.get(signature)??{ids,owners:[],files:[]};
   group.owners.push(sheet);
   groups.set(signature,group);
 }
 const batches=[...groups.values()].slice(offset,offset+take);
 const settings={},frames=[];
 for(const [i,batch] of batches.entries()){
   for(const [j,f] of figures.entries()){
     const {id,...body}=f;
     const file="set-"+(offset+i+1)+"-"+(j+1)+"-"+id+".png";
     frames.push({pack,model,preset:0,file,values:{...base,...body,lod},quality,light,context:false,camera});
     settings[file]={ids:batch.ids,pose:{clip,phase,weights:{},speed:1,playing:false}};
     batch.files.push(file);
   }
 }
 readReviewPlan({version:1,frames}); // applies the renderer's own input bounds
 return {plan:{version:1,frames},settings,batches};
}

/** @param options - Already verified PNGs, source title, six figure labels.
 * Only byte-proven source windows: no per-subject fitting, retouch, relief
 * map, filter or additional lighting. The detail strip is a second direct
 * crop from each image and NEVER replaces any part of a full-length view.
 */
export async function paintWardrobeSheet({sources,item,w,h}){
 const tiles=await Promise.all(sources.map(async ({png})=>{
  const img=new Image();img.src="data:image/png;base64,"+png;await img.decode();
  if(img.width!==w||img.height!==h)throw Error("Mismatched native capture size");return img;
 }));
 const cw=2*Math.ceil(h/3),gap=2,bar=Math.round(h*.15),caption=Math.round(h*.10);
 const detailH=Math.round(h*(item.id.includes("shoes")?.31:.21)),detailW=Math.round(cw*.5);
 const height=h+caption+detailH;
 const out=document.createElement("canvas");
 out.width=3*cw+gap*2;
 out.height=bar+height*2+gap;
 const g=out.getContext("2d");
 if(!g)throw Error("Missing proof sheet drawing context");
 g.fillStyle="#141f28";g.fillRect(0,0,out.width,out.height);
 const u=n=>Math.round(n*h);
 const label=(text,x,y,size,color,bold=false)=>{
   g.fillStyle=color;g.font=(bold?"bold ":"")+u(size)+"px Arial,sans-serif";g.fillText(text,x,y);
 };
 const white="#f0f4f6",muted="#bad0dc",warm="#efbc82";
 label("ARA    /    "+item.title,u(.035),u(.052),.039,white,true);
 label(item.id+"    ·    "+item.source+"    ·    "+item.quads+" quads",u(.035),u(.092),.024,warm);
 label("Near    /    HD    /    Idle 0.24    /    Fixed scale, camera and light    /    Below each view: 2× detail",u(.035),u(.128),.023,muted);
 for(let i=0;i<6;i++){
  const x=(i%3)*(cw+gap),y=bar+Math.floor(i/3)*(height+gap),v=sources[i].values;
  const pad=x+u(.03),py=y+h;
  g.drawImage(tiles[i],(w-cw)/2,0,cw,h,x,y,cw,h);
  label((i+1)+"  /  "+Math.round(100*v.height)+" cm",pad,py+u(.042),.031,white,true);
  label("Fat "+v.fat.toFixed(2)+"    Muscle "+v.muscle.toFixed(2)+"    Shape "+v.femininity.toFixed(2),pad,py+u(.078),.022,muted);
  // Estimate the projected landmark only to choose the detail window.
  // The whole-body views above all have identical coordinates.
  const ordinate=item.id.includes("shoes")?.907:item.id.includes("halter")?.944-.292*v.height:item.id.includes("fedora")?.944-.444*v.height:
    item.id.endsWith("jeans")?.944-.26*v.height:.944-.376*v.height;
  const top=Math.max(0,Math.min(h-Math.floor(detailH/2),Math.round(ordinate*h-detailH/4)));
  g.drawImage(tiles[i],Math.floor((w-detailW)/2),top,detailW,Math.floor(detailH/2),
    x,py+caption,cw,2*Math.floor(detailH/2));
 }
 return out.toDataURL("image/jpeg",.94).split(",")[1];
}

/** @param page - Current local review page (only Canvas layout, no new navigation).
 * @param dir - Newly created evidence directory, never a source directory.
 * @param report - Renderer report with applied item/pose confirmations.
 * @param views - Output of wardrobeViews for this exact batch.
 * @returns Unapproved receipts. A reviewer must still inspect and accept
 * each sheet before an item README can point to it. */
export async function writeWardrobeSheets(page,dir,report,views){
 const [w,h]=report.viewport;
 const found=new Map(report.frames.map(row=>[row.frame.file,row]));
 if(found.size!==views.plan.frames.length||found.size!==report.frames.length)
   throw Error("Missing or duplicate frame");
 const sheets=[];
 for(const batch of views.batches){
   const inputs=[],frames=[];
   for(const file of batch.files){
     const row=found.get(file),expected=views.plan.frames.find(f=>f.file===file);
     if(!row||!expected||row.state!=="captured-review-required"||!equal(row.frame,expected)||
       !equal(row.applied,views.settings[file])||row.camera?.length!==7||
       !row.camera.every((x,i)=>Number.isFinite(x)&&Math.abs(x-expected.camera[i])<1e-6)||
       row.effective?.quality!=="hd"||row.effective.context!==false)
       throw Error("Unproven outfit, pose, camera or quality "+file);
     const bytes=await readFile(join(dir,file));
     if(digest(bytes)!==row.imageSha256)throw Error("Changed framebuffer "+file);
     inputs.push({png:bytes.toString("base64"),values:expected.values});
     frames.push({file,values:expected.values,state:row.state,imageSha256:row.imageSha256});
   }
   for(const item of batch.owners){
     const jpeg=await page.evaluate(paintWardrobeSheet,{sources:inputs,item,w,h});
     const bytes=Buffer.from(jpeg,"base64");
     await writeFile(join(dir,item.id+".jpg"),bytes,{flag:"wx"});
     sheets.push({id:item.id,reviewed:false,sheetSha256:digest(bytes),outfit:batch.ids,
       camera:found.get(batch.files[0]).frame.camera,frames});
   }
 }
 await writeFile(join(dir,"unreviewed.json"),JSON.stringify({sheets},null,2)+"\n",{flag:"wx"});
 return sheets;
}
