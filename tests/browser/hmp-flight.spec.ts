import { test, expect } from "./render-test";

test("HMP travels from a live Models drawing into Space flight without a pilot",async ({page},info)=>{
  test.setTimeout(135000);
  const errors: string[] = [];
  page.on("pageerror",e=>errors.push(e.message));
  await page.setViewportSize({width:1200,height:740});
  const key = "star-wars/hmp-droid-gunship";
  await page.goto("/models.html?model="+encodeURIComponent(key));
  const launch = page.getByRole("button",{name:"Space flight",exact:true});
  await expect(launch).toBeEnabled({timeout:45000});
  const canvas = page.getByLabel("3D model");
  await page.getByLabel("Rendering quality").selectOption("hd");
  await expect(canvas).toHaveAttribute("data-ready","true",{timeout:30000});
  await info.attach("hmp-models",{body:await page.screenshot({type:"jpeg",quality:91}),contentType:"image/jpeg"});
  const opened = page.waitForEvent("popup");
  await launch.click();
  const space = await opened;
  space.on("pageerror",e=>errors.push(e.message));
  await space.setViewportSize({width:980,height:600});
  await expect(space.getByLabel("Pilot ship")).toHaveValue(key,{timeout:30000});
  await expect(space.getByLabel("Ship preset")).toHaveValue("current");
  await space.getByLabel("First nearby ship").selectOption("");
  await space.getByLabel("Second nearby ship").selectOption("");
  await space.getByRole("button",{name:"Start flight"}).click();
  const flight = space.getByLabel("Space flight viewport",{exact:true});
  await expect(flight).toHaveAttribute("data-ready","true",{timeout:55000});
  await expect(flight).toHaveAttribute("data-player","hmp-droid-gunship");
  await expect(flight).toHaveAttribute("data-seat","false");
  await expect(flight).toHaveAttribute("data-exhausts","16");
  await flight.focus();
  for(const bank of ["chin","cheeks","outer","all"]) {
    await space.keyboard.press("KeyB");
    await expect(flight).toHaveAttribute("data-emitter",bank,{timeout:7500});
  }
  await space.keyboard.down("KeyW");
  try {
    await expect.poll(async()=>Number(await flight.getAttribute("data-speed-mps")),{timeout:10000}).toBeGreaterThan(1);
  } finally {
    await space.keyboard.up("KeyW");
  }
  await space.keyboard.down("KeyF");
  try {
    await expect.poll(async()=>Number(await flight.getAttribute("data-launches")),{timeout:10000}).toBeGreaterThan(0);
    await info.attach("hmp-flight",{body:await space.screenshot({type:"jpeg",quality:93}),contentType:"image/jpeg"});
  } finally {
    await space.keyboard.up("KeyF");
  }
  await space.close();
  expect(errors).toEqual([]);
});
