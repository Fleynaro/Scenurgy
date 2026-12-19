import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("real Classic Alt rolls once, double tap reveals a continuous reverse and restores the selected view", async ({ page }, info) => {
  test.setTimeout(63_000);
  await page.setViewportSize({width:1200,height:740});
  await page.addInitScript({ path:"tools/provider-fixtures/no-gamepads.js" });
  const errors:string[]=[];
  page.on("pageerror", e=>errors.push(e.message));
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.goto("/games.html?game=space");
  await page.getByLabel("Pilot ship").selectOption("star-wars/x-wing");
  await page.getByLabel("First nearby ship").selectOption("");
  await page.getByLabel("Second nearby ship").selectOption("");
  await page.getByLabel("Ship geometry").selectOption("standard");
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByLabel("Resolution").selectOption("100");
  await page.getByRole("button",{name:"Start flight"}).click();
  const canvas=page.getByLabel("Space flight viewport",{exact:true});
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:26_000});
  const metric=(key:string)=>canvas.getAttribute("data-"+key).then(Number);
  const vector=async(key:string)=>(await canvas.getAttribute("data-"+key)??"").split(",").map(Number);
  const direction=async()=>{
    const [x=0,y=0,z=0,w=1]=await vector("attitude");
    return [2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)];
  };
  const frame=async(name:string)=>{
    const filename=info.outputPath(name+".jpg");
    await canvas.screenshot({path:filename,type:"jpeg",quality:94});
    await info.attach(name,{path:filename,contentType:"image/jpeg"});
  };
  await canvas.focus();
  // A single press cannot rotate the stationary fighter.
  await page.keyboard.press("AltLeft");
  const start=await vector("position");
  await page.waitForTimeout(360);
  expect(await vector("position")).toEqual(start);
  expect(await metric("hull-bank")).toBe(0);

  await page.keyboard.down("KeyW");
  try{await expect.poll(()=>metric("speed-mps")).toBeGreaterThan(25);}
  finally{await page.keyboard.up("KeyW");}
  // HUD packets are throttled to 100ms, so the first read after key-up can
  // still be accelerating. Measure after the released pedal and a new pose.
  await expect(canvas).toHaveAttribute("data-throttle","0.0000");
  const released=await canvas.getAttribute("data-position");
  if(!released)throw Error("Released throttle has no presented pose");
  await expect(canvas).not.toHaveAttribute("data-position",released);
  await expect(canvas).toHaveAttribute("data-throttle","0.0000");
  const pre=await direction(),coast=await metric("speed-mps");
  const record=process.env.SPACE_TRICK_RECORD==="1";
  const tape=record?await canvas.evaluateHandle((node)=>{
    const stream=(node as HTMLCanvasElement).captureStream(24);
    const recorder=new MediaRecorder(stream,{mimeType:"video/webm;codecs=vp8",videoBitsPerSecond:4_500_000});
    const chunks:Blob[]=[];
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
    recorder.start(150);
    return {recorder,chunks,stream};
  }):undefined;
  try {
    await expect(canvas).toHaveAttribute("data-camera","Chase");
    await page.keyboard.press("AltLeft");
    await expect(canvas).toHaveAttribute("data-trick","roll",{timeout:2600});
    expect(Math.abs(await metric("screen-bank"))).toBeLessThan(.003);
    await expect.poll(()=>metric("hull-bank"),{timeout:5200}).toBeCloseTo(2*Math.PI,3);
    await expect(canvas).toHaveAttribute("data-trick","",{timeout:1500});
    expect(Math.abs(await metric("speed-mps")-coast)).toBeLessThan(.2);
    expect(await metric("boost-charge")).toBeLessThan(.83);
    const afterRoll=await direction();
    expect(afterRoll.reduce((sum,d,i)=>sum+d*(pre[i]??0),0)).toBeGreaterThan(.999);
    await page.keyboard.press("KeyV");
    await expect(canvas).toHaveAttribute("data-camera","Cockpit");
    const classic=await vector("camera-offset");
    await page.keyboard.press("AltLeft");
    await page.waitForTimeout(65);
    await page.keyboard.press("AltLeft");
    await expect(canvas).toHaveAttribute("data-trick","reverse",{timeout:3000});
    await expect.poll(()=>metric("maneuver-camera"),{timeout:3400}).toBeGreaterThan(.77);
    expect(Math.hypot(...await vector("camera-offset"))).toBeGreaterThan(Math.hypot(...classic)+3);
    expect(Math.abs(await metric("screen-bank"))).toBeLessThan(.004);
    await frame("classic-alt-external");
    await expect(canvas).toHaveAttribute("data-trick","",{timeout:4800});
    await expect.poll(()=>metric("maneuver-camera"),{timeout:3000}).toBeLessThan(.006);
    await expect(canvas).toHaveAttribute("data-camera","Cockpit");
    const reversed=await direction();
    expect(reversed.reduce((sum,d,i)=>sum+d*(pre[i]??0),0)).toBeLessThan(-.998);
    expect(Math.abs(await metric("speed-mps")-coast)).toBeLessThan(.2);
    await frame("classic-alt-return");
    expect(errors).toEqual([]);
    console.log(JSON.stringify({coast,speed:await metric("speed-mps"),bank:await metric("hull-bank"),
      charge:await metric("boost-charge"),initialNose:pre,finalNose:reversed,lens:"Cockpit"}));
  } finally {
    if(tape) {
      const base64=await tape.evaluate(({recorder,chunks,stream})=>new Promise<string>((yes,no)=>{
        recorder.onstop=()=>{
          stream.getTracks().forEach(track=>track.stop());
          const reader=new FileReader();
          reader.onerror=no;reader.onload=()=>yes(String(reader.result).split(",")[1]??"");
          reader.readAsDataURL(new Blob(chunks,{type:"video/webm"}));
        };
        recorder.stop();
      }));
      const bytes=Buffer.from(base64,"base64");
      expect(bytes.length).toBeGreaterThan(16_000);
      const path=info.outputPath("spacesim-alt-native.webm");
      await writeFile(path,bytes);
      await info.attach("native keyboard sequence",{path,contentType:"video/webm"});
    }
  }
});
