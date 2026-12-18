/**
 * Real Windows Models checkout benchmark – cold private Chrome process per mode.
 * Run from either the repo or a foreign cwd; only the out-of-tree local artifact folder is written.
 * See stream-data/benchmark.md for the paired protocol and known comparisons.
 */
const { chromium }=require("playwright"), fs=require("node:fs"), path=require("node:path"), os=require("node:os");
const repo=path.resolve(__dirname,"../..");
const port=Number(process.env.MODELS_BENCH_PORT??4198);
if(!Number.isInteger(port)||port<1024||port>65535)throw Error("MODELS_BENCH_PORT must be a local user port");
const output=path.resolve(process.env.MODELS_BENCH_OUT??path.join(os.tmpdir(),"scenurgy-kondratovo-models-bench"));
fs.mkdirSync(output,{recursive:true});
const variant=process.argv[2]??"test-native", option=process.argv[3]??"sample", mode=process.argv[4]==="off"?"off":"on";
if(!/^[a-z0-9-]+$/.test(variant))throw Error("invalid variant");
const url="http://127.0.0.1:"+port+"/models.html?model=real-cities%2Fperm-kondratovo-karl-marx";
(async()=>{
const browser=await chromium.launch({channel:"chrome",headless:true,args:["--use-angle=d3d11","--disable-background-networking"]});
try{
 const p=await browser.newPage({viewport:{width:1600,height:813},deviceScaleFactor:1});
 const c=await p.context().newCDPSession(p); await c.send("Performance.enable");
 const faults=[],payloadRequests=[];p.on("request",r=>{if(/stream-data|archive-inventory|catalogue\.generated/.test(r.url()))payloadRequests.push({at:Date.now(),name:new URL(r.url()).pathname});});p.on("pageerror",e=>faults.push(e.message));p.on("requestfailed",r=>{if(r.url().startsWith("http://127.0.0.1"))faults.push(r.failure()?.errorText??"failed")});
 await p.addInitScript((value)=>{
   localStorage.setItem("models.gameChunks",value);
   performance.setResourceTimingBufferSize(12000);
   const s=window.__permPerf={frames:[],gaps:[],tasks:[],worker:[],scheduler:[],last:0,firstDraw:null,firstGalleryDraw:null,queue:0,maxQueue:0};
   new PerformanceObserver(r=>{for(const e of r.getEntries())s.tasks.push([e.startTime,e.duration,e.attribution?.[0]?.name??""]);}).observe({type:"longtask",buffered:true});
    const watch=new MutationObserver(ms=>{
     for(const m of ms) if(m.attributeName==="data-stream-queued"||m.attributeName==="data-stream-builds"){
      const a=m.target.dataset,k=Object.fromEntries(Object.entries(a));s.scheduler.push({at:performance.now(),...k});break;
     }
   });
   watch.observe(document,{attributes:true,subtree:true,attributeFilter:["data-stream-queued","data-stream-builds"]});
   const W=window.Worker;let names=0;
   window.Worker=class extends W{
     constructor(...a){super(...a); this.qaId=++names;this.qaMode=a[1]?.name??"";this.qaOpen=new Map;
       // A deterministic test gate, used only by --return-and-switch after its measured flights.
       // It holds one real completed payload at the browser Worker boundary, not the application geometry.
       super.addEventListener("message",ev=>{const gate=window.__permGate;
        if(gate?.armed===ev.data?.kind&&!gate.held){ev.stopImmediatePropagation();gate.armed=null;gate.held=true;gate.worker=this.qaId;
          const data=ev.data;gate.release=()=>{gate.held=false;this.dispatchEvent(new MessageEvent("message",{data}));};}});
       super.addEventListener("message",({data:d})=>{
         const id=d?.token??d?.requestId??d?.serial;
         const elapsed=this.qaOpen.has(id)?performance.now()-this.qaOpen.get(id):null;
         if(elapsed!==null){this.qaOpen.delete(id); s.queue--}
         s.worker.push({at:performance.now(),dir:"reply",kind:d?.kind??d?.type,mode:this.qaMode,worker:this.qaId,seq:id,elapsed,cellId:d?.cellId,ms:d?.buildMs,triangles:d?.summary?.triangles,meshCount:d?.model?.meshes?.length,depth:s.queue});
       });
     }
     postMessage(d,...a){const id=d?.token??d?.requestId??d?.serial;
      const now=performance.now();if(id!==undefined&&!this.qaOpen.has(id)){this.qaOpen.set(id,now); s.maxQueue=Math.max(s.maxQueue,++s.queue)}
      s.worker.push({at:now,dir:"request",kind:d?.kind??d?.type,mode:this.qaMode,worker:this.qaId,seq:id,cellId:d?.cellId,lod:d?.lod,depth:s.queue});
      return super.postMessage(d,...a);
     }
     terminate(){s.queue-=this.qaOpen.size;this.qaOpen.clear();return super.terminate()}
   };
   let tri=0, draws=0, currentCanvas=null;
   for (const ctor of [window.WebGLRenderingContext,window.WebGL2RenderingContext]) {
     if(!ctor)continue;
     for(const [method,index,inst] of [["drawElements",1,-1],["drawArrays",2,-1],["drawElementsInstanced",1,4],["drawArraysInstanced",2,3],["drawRangeElements",3,-1]]){
      const x=ctor.prototype[method];if(typeof x!=="function")continue;
      Object.defineProperty(ctor.prototype,method,{writable:true,configurable:true,value:function(...args){
        if(this.canvas!==currentCanvas)currentCanvas=this.canvas;
        if(this.canvas?.getAttribute?.("aria-label")==="3D model") {
          const now=performance.now(); if(s.firstDraw===null)s.firstDraw=now;
          draws++;
          if(args[0]===4)tri+=(args[index]??0)/3*(inst<0?1:args[inst]??1);
          if(s.firstGalleryDraw===null&&tri>1000&&Number(document.querySelector("[data-triangles]")?.dataset.triangles)>1000)s.firstGalleryDraw=now;
        }return x.apply(this,args);
      }});
     }
   }
   const t=(now)=>{if(s.last){s.gaps.push([now,now-s.last]);if(tri>0||draws>0)s.frames.push([now,tri,draws]);}s.last=now;tri=draws=0;requestAnimationFrame(t)};requestAnimationFrame(t);
 },mode);
 await p.goto(url,{waitUntil:"domcontentloaded",timeout:180000});
 const canvas=p.locator("canvas[aria-label='3D model']");
 await p.waitForFunction(()=>Number(document.querySelector("[data-triangles]")?.getAttribute("data-triangles"))>1000&&window.__permPerf.firstGalleryDraw!==null,{},{timeout:125000});
 const cameraPath=await p.evaluate(async()=>{
  // Resolve the module which created this native canvas вЂ“ a renamed dev bundler path is OK.
  // This test moves the actual camera, not a second Babylon scene or an app-specific debugging endpoint.
  let u=performance.getEntriesByType("resource").find(x=>/babylonjs_core_Engines_engine\.js(?:\?|$)|core\/Engines\/engine\.js(?:\?|$)/.test(x.name))?.name;
  if(!u){
   const src=await fetch("/gallery/rendering/index.ts").then(r=>r.text());
   const path=src.match(/import\s*\{\s*Engine\s*\}\s*from\s*["']([^"']+)["']/)?.[1];
   if(path)u=new URL(path,location.href).href;
  }
  if(!u)return performance.getEntriesByType("resource").filter(x=>/engine|babylon/i.test(x.name)).map(x=>x.name).slice(0,40);
  const M=await import(u),c=document.querySelector("canvas[aria-label='3D model']");
  const en=M.Engine?.Instances?.find(x=>x.getRenderingCanvas()===c),scene=en?.scenes?.find(s=>s.activeCamera);
  if(!scene)throw Error("Babylon engine resource found but genuine camera is not available: "+u);
  window.__gameCameraProbe=scene;return new URL(u).pathname;
 }).catch(e=>String(e));
 if(typeof cameraPath!=="string"||!cameraPath.startsWith("/"))throw Error("Native camera probe could not resolve engine: "+JSON.stringify(cameraPath));
 const installed=await p.evaluate(()=>({at:performance.now(),triangles:Number(document.querySelector("[data-triangles]").dataset.triangles)}));
 await p.getByRole("button",{name:"Day",exact:true}).click();
 await p.locator("select[data-texture-edge]").selectOption("hd");
 const pt=await canvas.boundingBox();const x=pt.x+pt.width*.52,y=pt.y+pt.height*.50;
 await p.waitForTimeout(1400);
 async function snap(label) {
   let k=await p.evaluate(()=>{
    const c=document.querySelector("canvas[aria-label='3D model']"),g=c.getContext("webgl2")??c.getContext("webgl"),a=document.querySelector("[data-triangles]");
    return { at:performance.now(),triangles:Number(a.dataset.triangles),queueData:c.dataset,stageData:a.dataset,rect:[c.width,c.height],gpuState:g.getError(),scene:(()=>{const s=window.__gameCameraProbe,m=s?.activeCamera;return m?{eye:m.position.asArray(),target:m.target.asArray(),meshes:s.meshes.length,activeMeshes:s.getActiveMeshes().length,activeTris:s.getActiveIndices()/3,residentGameTris:s.meshes.filter(v=>v.name.startsWith("grid/")).reduce((n,v)=>n+v.getTotalIndices()/3,0),ownedMeshes:s.getActiveMeshes().data.slice(0,s.getActiveMeshes().length).reduce((o,v)=>{const id=v?.name?.split("/")[1];if(v?.name?.startsWith("grid/")&&id)o[id]=(o[id]??0)+1;return o},{}),liveCells:[...new Set(s.meshes.flatMap(v=>v.name.startsWith("grid/")?[v.name.split("/")[1]]:[]))].sort()}:null})(),rs:performance.getEntriesByType("resource").filter(v=>/stream-data|archive-inventory|catalog\.generated/.test(v.name)).map(v=>[new URL(v.name).pathname,v.startTime,v.duration,v.decodedBodySize])};
   });
   k.label=label;k.cdp=Object.fromEntries((await c.send("Performance.getMetrics")).metrics.map(m=>[m.name,m.value]));
   return k;
 }
 const snapshots=[await snap("overview-settled")],operator=[];let flightReport=null,roundTrip=null,pin=null;
 const extra=process.argv.includes("return-and-switch")?require("./real-city-return-phase.cjs"):null;
 async function mark(n){operator.push({name:n,at:await p.evaluate(()=>performance.now())});}
 await p.mouse.move(x,y);await mark("wheel-start");
 for(let i=0;i<13;i++){await p.mouse.wheel(0,-450);await p.waitForTimeout(65);}
 await mark("wheel-end");await p.waitForTimeout(1000);snapshots.push(await snap("high-zoom"));
 await mark("cruise-start");
 // Fixed world-space corridor through actual cells, after the same physical wheel sequence.
 // Rightward UI drags depend on current rendered content/camera fit, so are not an equal A/B route.
 async function go(e,n,az){
   await p.evaluate(({e,n,az})=>{const s=window.__gameCameraProbe,cam=s.activeCamera,vec=cam.position.clone();
     const trig=az*Math.PI/180,d=45,tx=e+Math.sin(trig)*d,tz=-n-Math.cos(trig)*d;
     vec.set(tx,4,tz);cam.setTarget(vec.clone());
     vec.set(e,11,-n);cam.setPosition(vec);
     cam.inertialAlphaOffset=cam.inertialBetaOffset=cam.inertialRadiusOffset=0;
     cam.inertialPanningX=cam.inertialPanningY=0;
     s.getEngine().getRenderingCanvas().dispatchEvent(new WheelEvent("wheel",{deltaY:0,bubbles:true,cancelable:true}));
   },{e,n,az});
 }
 for(const [i,[e,n,az]] of [[-7,-42,187],[-7,-125,175],[23,-207,126],[102,-247,102],[197,-275,109],[302,-303,106],[370,-371,179],[-7,-42,187]].entries()){
   await mark("station-"+i);
   await go(e,n,az);
   await p.waitForTimeout(i===7?1200:600);
   snapshots.push(await snap("route-"+i));
 }
 await mark("cruise-end");await p.waitForTimeout(1400);snapshots.push(await snap("after-cruise"));
 if(option==="images")await canvas.screenshot({path:path.join(output,variant+"-after-cruise.png")});
 if(process.argv.includes("flight")){
   await go(-7,-42,187);await p.waitForTimeout(1100);
   try{await p.waitForFunction(()=>+(document.querySelector("[data-triangles]").dataset.streamQueued??0)===0&&+(document.querySelector("canvas[aria-label='3D model']").dataset.streamUploadQueued??0)===0,{},{timeout:3000})}catch{}
   if(extra&&mode==="on"){pin=await extra.startPin(p,canvas,go);await go(-7,-42,187);}
   const route=[[-7,-42],[-9,-124],[18,-207],[112,-259],[207,-277],[299,-305],[372,-371]];
   const duration=6200;
   snapshots.push(await snap("flight-start"));
   await mark("continuous-start");
   const flights=await p.evaluate(({route,duration})=>new Promise(resolve=>{
     const s=window.__gameCameraProbe,cam=s.activeCamera,c=s.getEngine().getRenderingCanvas();
     const stats=()=>document.querySelector("[data-triangles]").dataset;
     const lens=cam.position.clone(),eye=cam.position.clone();
     const cumulative=[0];
     for(let i=1;i<route.length;i++)cumulative.push(cumulative.at(-1)+Math.hypot(route[i][0]-route[i-1][0],route[i][1]-route[i-1][1]));
     const t0=performance.now(),ticks=[];let last=0;
     function frame(t){
       const progress=Math.min(1,(t-t0)/duration),distance=progress*cumulative.at(-1);
       let i=1;while(i<cumulative.length-1&&distance>cumulative[i])i++;
       const a=route[i-1],b=route[i],k=(distance-cumulative[i-1])/(cumulative[i]-cumulative[i-1]), x=a[0]+(b[0]-a[0])*k,n=a[1]+(b[1]-a[1])*k;
       const sx=b[0]-a[0],sn=b[1]-a[1],m=Math.hypot(sx,sn);
       lens.set(x+sx*45/m,4,-n-sn*45/m);eye.set(x,11,-n);
       cam.setTarget(lens.clone());cam.setPosition(eye);
       cam.inertialAlphaOffset=cam.inertialBetaOffset=cam.inertialRadiusOffset=0;
       cam.inertialPanningX=cam.inertialPanningY=0;
       c.dispatchEvent(new WheelEvent("wheel",{deltaY:0,bubbles:true,cancelable:true}));
       if(t-last>130||progress>=1){
        ticks.push({t,progress,distance,actual:cam.position.asArray(),expected:[x,11,-n],queue:+(stats().streamQueued??0),gpuQueued:+(c.dataset.streamUploadQueued??0),resident:Number(stats().triangles??0),
         on:[...new Set(s.meshes.flatMap(v=>v.name.startsWith("grid/")?[v.name.split("/")[1]]:[]))].sort()});
        last=t;
       }
       if(progress<1)requestAnimationFrame(frame);
       else resolve(ticks);
     }
     requestAnimationFrame(frame);
   }),{route,duration});
   await mark("continuous-stop");
   snapshots.push(await snap("flight-end"));
   try{await p.waitForFunction(()=>+(document.querySelector("[data-triangles]").dataset.streamQueued??0)===0&&+(document.querySelector("canvas[aria-label='3D model']").dataset.streamUploadQueued??0)===0,{},{timeout:4500})}catch{}
   snapshots.push(await snap("flight-settled"));
   const m=JSON.parse(fs.readFileSync(path.resolve(repo,"asset-packs/real-cities/perm/kondratovo/stream-data/manifest.json")));
   const expected=flights.map(t=>{
     const [x,y,z]=t.expected;return m.filter(({box})=>Math.hypot(Math.max(box[0]-x,0,x-box[2]),Math.max(box[1]+z,0,-z-box[3]),(y-7)*.65)<=56).map(({id})=>id);
   });
   const scores=flights.map((t,i)=>({t:t.t,seconds:t.progress*duration/1000,distance:t.distance,queue:t.queue,gpuQueued:t.gpuQueued,live:t.on.length,
    drift:Math.hypot(...t.actual.map((v,j)=>v-t.expected[j])),expected:expected[i],missing:expected[i].filter(id=>!t.on.includes(id))}));
   flightReport={duration,maxDeviationM:Math.max(...scores.map(x=>x.drift)),totalM:scores.at(-1).distance,missingShares:scores.map(x=>x.missing.length/Math.max(x.expected.length,1)),scores};
   if(option==="images")await canvas.screenshot({path:path.join(output,variant+"-flight.png")});
   if(extra&&pin){roundTrip=await extra.verify(p,canvas,go,pin,route,duration);fs.writeFileSync(path.join(output,variant+"-return.json"),JSON.stringify(roundTrip,null,2));console.log("RETURN_QA",JSON.stringify(roundTrip));}

 }
 if(process.argv.includes("natural-switch")){const a=await require("./real-city-return-phase.cjs").natural(p,go);fs.writeFileSync(path.join(output,variant+"-natural.json"),JSON.stringify(a,null,2));console.log("NATURAL_SWITCH",JSON.stringify(a));}
 const s=await p.evaluate(()=>({...window.__permPerf,navigation:performance.getEntriesByType("navigation").map(v=>v.toJSON())}));
 const q=(v,f)=>v.length?v.sort((a,b)=>a-b)[Math.min(v.length-1,Math.floor(v.length*f))]:null;
 const intervals=[[0,snapshots[0].at],[snapshots[0].at,snapshots[1].at],[snapshots[1].at,snapshots.find(s=>s.label==="after-cruise").at]];
 if(flightReport)intervals.push([operator.find(s=>s.name==="continuous-start").at,operator.find(s=>s.name==="continuous-stop").at]);
 const paintGaps=intervals.map(([a,b])=>{
   const ff=s.frames.filter(x=>x[0]>=a&&x[0]<=b).map(x=>x[0]);
   const gaps=ff.slice(1).map((t,i)=>t-ff[i]);return {count:ff.length,p50:q([...gaps],.5),p95:q([...gaps],.95),max:gaps.length?Math.max(...gaps):null};
 });
 const lastFlight=flightReport?snapshots.find(x=>x.label==="flight-end"):undefined;
 const startFlight=flightReport?snapshots.find(x=>x.label==="flight-start"):undefined;
 const ms=(n)=>lastFlight&&startFlight?Math.round((lastFlight.cdp[n]-startFlight.cdp[n])*1000):null;
 const report={roundTrip,variant,mode,url,cameraPath,installed,operator,snapshots,faults,payloadRequests,flightReport,perf:s,summary:{nativeGLPaintGaps:paintGaps,flightCpuTaskMs:ms("TaskDuration"),flightJsMs:ms("ScriptDuration"),firstDraw:s.firstDraw,firstModelDraw:s.firstGalleryDraw,visibleMs:installed.at,firstSettled:snapshots[0].at,longTasks:intervals.map(([a,b])=>s.tasks.filter(x=>x[0]>=a&&x[0]<=b).map(x=>x[1])),frameGapP95:intervals.map(([a,b])=>q(s.gaps.filter(x=>x[0]>=a&&x[0]<=b).map(x=>x[1]),.95)),webglSubmittedTrisP50:intervals.map(([a,b])=>q(s.frames.filter(x=>x[0]>=a&&x[0]<=b).map(x=>x[1]),.5)),webglSubmittedDrawsP50:intervals.map(([a,b])=>q(s.frames.filter(x=>x[0]>=a&&x[0]<=b).map(x=>x[2]),.5)),sceneTriangleCounts:snapshots.map(k=>k.triangles),maxOutstanding:s.maxQueue,maxScheduled:Math.max(0,...s.scheduler.map(x=>Number(x.streamQueued??0))),cellRequests:s.worker.filter(x=>x.dir==="request"&&x.kind==="cell").length,flight:flightReport?{maxDeviationM:flightReport.maxDeviationM,totalM:flightReport.totalM,partialNearShareMedian:mode==="on"?q(flightReport.missingShares,.5):null,partialNearShareP95:mode==="on"?q(flightReport.missingShares,.95):null,endQueue:snapshots.at(-1).stageData.streamQueued,endUploadQueue:snapshots.at(-1).queueData.streamUploadQueued,endErrors:snapshots.at(-1).stageData.streamErrors,endLive:snapshots.at(-1).scene.liveCells.length}:null,cellCompletions:s.worker.filter(x=>x.dir==="reply"&&x.kind==="cell").length,repliesMs:s.worker.filter(x=>x.dir==="reply").map(x=>[x.kind,Math.round(x.elapsed??0),Math.round(x.ms??0)]).slice(0,8),stops:snapshots.map(x=>[x.label,x.scene?.eye,x.scene?.activeMeshes,x.scene?.activeTris,x.stageData.streamNear,x.stageData.streamMid,x.stageData.streamFar,x.stageData.streamBuilds,x.stageData.streamQueued])}};
 fs.writeFileSync(path.join(output,"models-perf-"+variant+".json"),JSON.stringify(report,null,2));console.log(JSON.stringify({output,...report.summary},null,2));
}finally{await browser.close()}
})().catch(e=>{console.error(e.stack??e);process.exitCode=1});
