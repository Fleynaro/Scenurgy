import { expect,test } from "@playwright/test";

/** No clock injection, actor setup, camera commands or page-internal event
 * generation. Observe a real game continuously through at least one edit. */
test("the live broadcast stays with a pair through the next angle or its loss",async ({page},info)=>{
  test.setTimeout(155_000);
  if(process.env.SCENURGY_NO_GAMEPADS==="1")
    await page.context().addInitScript({path:"tools/provider-fixtures/no-gamepads.js"});
  await page.setViewportSize({width:1366,height:768});
  const errors:string[]=[];
  page.on("pageerror",error=>errors.push(error.message));
  page.on("console",msg=>{
    if(/SHADER ERROR|Unable to compile effect/iu.test(msg.text())) errors.push(msg.text());
  });
  const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
  await page.goto("/games.html");
  await page.getByRole("link",{name:"Space flight"}).click();
  await click("Observe");
  await page.getByLabel("Era",{exact:true}).selectOption("empire");
  await page.getByLabel("Arena seed").fill("859");
  await page.getByLabel("Fighters per side").selectOption("3");
  await page.getByLabel("Include support craft").uncheck();
  await page.getByLabel("Materials").selectOption("hd");
  await page.getByLabel("Resolution").selectOption("100");
  await click("Watch battle");
  const canvas=page.getByLabel("Space flight viewport",{exact:true});
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:70_000});
  await expect(canvas).toHaveAttribute("data-mode","observe");
  await expect(canvas).toHaveAttribute("data-player","");
  const caption=page.locator(".tv-caption");
  const chapters=new Map<string,{pair:string;beat:string}>();
  let complete=false;
  await expect.poll(async()=>{
    const state=await caption.evaluate(c=>({...c.dataset}));
    const {chapter,pair,beat,subject}=state;
    if(!chapter || !pair || !beat || !subject) return false;
    const series=chapters.get(chapter);
    expect(pair.split(":")).toContain(subject);
    if(series) {
      expect(pair).toBe(series.pair);
      if(beat!==series.beat) complete=true;
    } else if(beat==="Pursuit" || beat==="Crossing" || beat==="Flyby") {
      chapters.set(chapter,{pair,beat});
    }
    if(process.env.FLEET_FRAMES && (!series || complete)){
      const name="chapter-"+chapter+"-"+beat;
      const body=await page.screenshot({path:process.env.FLEET_FRAMES+"/"+name+".jpg",type:"jpeg",quality:95});
      await info.attach(name,{body,contentType:"image/jpeg"});
    }
    return complete;
  },{timeout:60_000,intervals:[90,120]}).toBe(true);
  await expect(canvas).not.toHaveAttribute("data-npc-turns","0");
  expect(await canvas.evaluate(c=>c.dataset.launches===c.dataset.npcTurns)).toBe(true);
  await click("Exit");
  await expect(caption).toHaveCount(0);
  expect(errors).toEqual([]);
});
