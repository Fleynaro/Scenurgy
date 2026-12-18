"use strict";
const assert=require("node:assert/strict");
const point=[-7,-42,87];
function stageSnapshot(){
 const s=window.__gameCameraProbe,c=s.getEngine().getRenderingCanvas(),a=document.querySelector("[data-game-chunks]").dataset;
 const keys=[],ids={};let resident=0;for(const m of s.meshes)if(m.name.startsWith("grid/")&&m.isEnabled()&&!m.isDisposed()){
 const [,id]=m.name.split("/");keys.push(m.name);(ids[id]??=[]).push(m.uniqueId);resident+=m.getTotalIndices()/3;}
 return {mode:a.gameChunks,queued:+(a.streamQueued??0),upload:+(c.dataset.streamUploadQueued??0),ready:c.dataset.ready,errors:+(a.streamErrors??0),
 active:new Set(keys).size,duplicateKeys:keys.length-new Set(keys).size,ids,rendered:resident,statsTris:+(a.triangles??0),gpuTris:+(c.dataset.streamResidentTriangles??0),eye:s.activeCamera.position.asArray()};
}
async function settled(p,mode="on"){
 await p.waitForFunction(mode=>{const s=window.__gameCameraProbe,c=s.getEngine().getRenderingCanvas(),a=document.querySelector("[data-game-chunks]").dataset;
 const g=s.meshes.some(m=>m.name.startsWith("grid/")&&m.isEnabled()&&!m.isDisposed());
 return a.gameChunks===mode&&c.dataset.ready==="true"&&+a.triangles>700&&(mode==="off"?!g:(g&&+a.streamBuilds>0&&+a.streamQueued===0&&+c.dataset.streamUploadQueued===0));},mode,{timeout:60000});
 // Stats publish is throttled. The next sample must agree, not a one-frame zero after a toggle.
 await p.waitForTimeout(190);return p.evaluate(stageSnapshot);
}
async function buildingAt(p,canvas,go,previous){
 await go(...point);await p.waitForTimeout(240);const pre=await settled(p);
 const points=previous?[previous.uv]:[[.49,.48],[.43,.44],[.55,.41],[.52,.57],[.36,.55],[.64,.43],[.65,.55]];
 const bb=await canvas.boundingBox();assert(bb);
 let out;
 for(const uv of points){
 const probe=await canvas.evaluate((c,uv)=>{const s=window.__gameCameraProbe,bb=c.getBoundingClientRect(),a=s.pick(bb.width*uv[0],bb.height*uv[1],m=>m.isEnabled()&&m.isVisible&&m.isPickable);
 const m=a?.pickedMesh;return m?{mesh:m.name,unique:m.uniqueId,point:a.pickedPoint.asArray()}:null;},uv);
 if(!probe?.mesh.startsWith("grid/"))continue;
 await p.mouse.click(bb.x+bb.width*uv[0],bb.y+bb.height*uv[1]);const info=p.locator(".part-info[data-part]");
 try{await info.waitFor({state:"visible",timeout:1300});}catch{continue;}
 const id=await info.getAttribute("data-part"),material=await info.locator("span").first().innerText();if(!id?.includes("karlmarx4.105887111"))continue;
 out={...probe,uv,id,material:material.split(" · ")[0],cell:probe.mesh.split("/")[1],duplicateKeys:pre.duplicateKeys,triangles:pre.rendered};
 // Leave the inspector closed in a moving performance sample. Clear by its genuine UI.
 await info.getByRole("button",{name:"Clear",exact:true}).click();
 const params=p.getByRole("button",{name:"Parameters",exact:true});if(await params.count())await params.click();
 break;
 }
 assert(out,"No verified native pick of the public residential wall or roof from the original camera.");
 return out;
}
function drawGaps(s,a,b){const v=s.filter(x=>x[0]>=a&&x[0]<=b).map(x=>x[0]);const g=v.slice(1).map((x,i)=>x-v[i]).sort((a,b)=>a-b);
 return {samples:v.length,p95:g[Math.floor(g.length*.95)]??null,max:g.at(-1)??null};}
async function verify(p,canvas,go,pin,path,duration){
 const far=await settled(p);assert(!far.ids[pin.cell],"Starting geographic owner still present at far station; no proven eviction.");
 const forward=await p.evaluate(()=>window.__permPerf.frames.map(x=>x[0]));assert(forward.length);
 const reversed=[...path].reverse(),flight=await p.evaluate(({reversed,duration})=>new Promise(resolve=>{
 const s=window.__gameCameraProbe,cam=s.activeCamera,c=s.getEngine().getRenderingCanvas(),dir=cam.position.clone(),eye=cam.position.clone();
 const dist=[0];for(let i=1;i<reversed.length;i++)dist.push(dist.at(-1)+Math.hypot(reversed[i][0]-reversed[i-1][0],reversed[i][1]-reversed[i-1][1]));
 const start=performance.now(),ticks=[];let last=0;
 const draw=now=>{const t=Math.max(0,Math.min(1,(now-start)/duration)),d=t*dist.at(-1);let j=1;
 while(j<dist.length-1&&d>dist[j])j++;const a=reversed[j-1],b=reversed[j],q=(d-dist[j-1])/(dist[j]-dist[j-1]),u=b[0]-a[0],v=b[1]-a[1],m=Math.hypot(u,v),e=a[0]+q*u,n=a[1]+q*v;
 dir.set(e+45*u/m,4,-n-45*v/m);eye.set(e,11,-n);cam.setTarget(dir.clone());cam.setPosition(eye);cam.inertialAlphaOffset=cam.inertialBetaOffset=cam.inertialRadiusOffset=cam.inertialPanningX=cam.inertialPanningY=0;
 c.dispatchEvent(new WheelEvent("wheel",{deltaY:0,bubbles:true,cancelable:true}));
 if(now-last>100||t===1){let ids=new Set(s.meshes.flatMap(x=>x.name.startsWith("grid/")&&x.isEnabled()?[x.name.split("/")[1]]:[]));ticks.push({d,eye:cam.position.asArray(),actual:ids.size,gpu:+c.dataset.streamResidentTriangles,queue:+c.dataset.streamUploadQueued});last=now;}
 if(t<1)requestAnimationFrame(draw);else resolve({start,stop:performance.now(),length:dist.at(-1),ticks});};requestAnimationFrame(draw);
 }),{reversed,duration});
 const second=await buildingAt(p,canvas,go,pin);
 assert.equal(second.id,pin.id);assert.equal(second.material,pin.material);assert.equal(second.cell,pin.cell);
 assert.notEqual(second.unique,pin.unique,"Fresh GPU mesh should be created after genuine eviction.");
 assert.equal(second.duplicateKeys,pin.duplicateKeys,"Extra draws remain after returning");
 const switcher=p.getByRole("switch",{name:"Игровые чанки"});
 const trace=[];
 async function state(name,extra={}){const s=await p.evaluate(stageSnapshot);trace.push({name,mode:s.mode,queued:s.queued,upload:s.upload,errors:s.errors,keys:Object.keys(s.ids).length,triangles:s.rendered,statsTris:s.statsTris,...extra});return s;}
 async function arm(kind){await p.evaluate(kind=>{window.__permGate={armed:kind,held:false,release:null}},kind);}
 async function awaitHeld(){await p.waitForFunction(()=>!!window.__permGate?.held,undefined,{timeout:30000});}
 async function release(){await p.evaluate(()=>window.__permGate?.release?.());}
 const t0=await p.evaluate(()=>performance.now());
 await arm("cell");await go(400,-340,265);await awaitHeld();await state("ON real completed cell held before dispatch",{held:true});
 await switcher.click();await p.waitForFunction(()=>document.querySelector("[data-game-chunks]").dataset.gameChunks==="off");
 await release();const off=await settled(p,"off");assert.equal(Object.keys(off.ids).length,0);await state("OFF after old result");assert(!off.errors);
 await switcher.click();await settled(p,"on");await state("ON after full fallback");
 // Now interrupt in the opposite direction during a genuine FULL build, not an idle toggle.
 await arm("build");await switcher.click();await awaitHeld();await state("OFF full response held",{held:true});
 await switcher.click();await release();await settled(p,"on");await go(...point);await p.waitForTimeout(180);const end=await settled(p,"on");
 assert(!end.errors&&end.rendered>1000&&end.queued===0&&end.upload===0);await state("ON settled after stale full response");
 const again=await buildingAt(p,canvas,go,pin);assert.equal(again.id,pin.id);assert.equal(again.material,pin.material);
 assert.equal(again.duplicateKeys,second.duplicateKeys);
 const clock=await p.evaluate(()=>({now:performance.now(),frames:window.__permPerf.frames,tasks:window.__permPerf.tasks}));
 return {outboundHome:pin,returnHome:second,afterToggleHome:again,farHadStartingOwner:!!far.ids[pin.cell],reverseMetres:flight.length,reverseCameraSamples:flight.ticks.length,
 reversePaintGapsMs:drawGaps(clock.frames,flight.start,flight.stop),reverseLongTasks:clock.tasks.filter(t=>t[0]>=flight.start&&t[0]<=flight.stop).map(t=>t[1]),
 switchWallGapsMs:drawGaps(clock.frames,t0,clock.now),switchLongTasks:clock.tasks.filter(t=>t[0]>=t0&&t[0]<=clock.now).map(t=>t[1]),trace};
}
/** Physical wheel wakes at a normal animation cadence keep submitted-paint gaps meaningful
 * even when idle Models would sleep. There are no held, replayed or delayed worker messages. */
async function natural(p,go) {
 const sw=p.getByRole("switch",{name:"Игровые чанки"}),out=[];
 await go(-7,-42,87);await p.waitForTimeout(200);await settled(p,"on");
 await p.evaluate(()=>{const state=window.__perfWakes={on:true,count:0};const c=window.__gameCameraProbe.getEngine().getRenderingCanvas();
  function next(){if(!state.on)return;state.count++;c.dispatchEvent(new WheelEvent("wheel",{deltaY:0,bubbles:true,cancelable:true}));requestAnimationFrame(next);}next();});
 try{for(const target of ["off","on"]){
  let profile;
  if(target==="off"&&process.argv.includes("profile-switch")){profile=await p.context().newCDPSession(p);await profile.send("Profiler.enable");await profile.send("Profiler.setSamplingInterval",{interval:400});await profile.send("Profiler.start");}
  const start=await p.evaluate(()=>performance.now());await sw.click();const stable=await settled(p,target);
  if(profile){const out=await profile.send("Profiler.stop");const by=new Map(out.profile.nodes.map(n=>[n.id,n])),sum=new Map(),nested=new Map();for(const n of by.values())for(const child of n.children??[])by.get(child).parent=n.id;
   const key=n=>(n.callFrame.functionName||"(anonymous)")+" @ "+n.callFrame.url.split("/").at(-1).split("?")[0]+":"+(n.callFrame.lineNumber+1);
   for(let i=0;i<out.profile.samples.length;i++){let n=by.get(out.profile.samples[i]);const dt=out.profile.timeDeltas[i]/1000;sum.set(key(n),(sum.get(key(n))??0)+dt);
    const seen=new Set();while(n){const k=key(n);if(!seen.has(k)){nested.set(k,(nested.get(k)??0)+dt);seen.add(k);}n=n.parent?by.get(n.parent):null;}}
   console.log("TOP_SELF_MS",JSON.stringify([...sum].sort((a,b)=>b[1]-a[1]).slice(0,19)));console.log("TOP_CUMULATIVE_MS",JSON.stringify([...nested].sort((a,b)=>b[1]-a[1]).slice(0,33)));await profile.detach();}
  const r=await p.evaluate(()=>({stop:performance.now(),ff:window.__permPerf.frames,tasks:window.__permPerf.tasks,
   recent:window.__permPerf.worker.filter(x=>x.kind==="build").slice(-2)}));
  out.push({target,ms:r.stop-start,gaps:drawGaps(r.ff,start,r.stop),longTasks:r.tasks.filter(t=>t[0]>=start&&t[0]<=r.stop).map(t=>t[1]),recent:r.recent,
   queue:stable.queued,upload:stable.upload,errors:stable.errors,loaded:Object.keys(stable.ids).length,gridTris:stable.rendered,triangles:stable.statsTris,duplicateKeys:stable.duplicateKeys});
 }}finally{await p.evaluate(()=>{window.__perfWakes.on=false});}
 return out;
}
module.exports={startPin:buildingAt,verify,natural};