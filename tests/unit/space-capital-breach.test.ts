import { expect, it, vi } from "vitest";
import { BreachTimeline, maxBreaches } from "../../apps/client/games/space/breach/timeline";
import type { Aperture } from "../../apps/client/games/space/breach/aperture";

const mouth = (x: number): Aperture => ({
  point: [x,0,0], normal: [0,1,0], radius: 1, brush: 3, hearth: { inset:.2, halfWidth:.42 },
});

it("retains admitted sources beyond an old timer, rotates a capped plume fairly, and resets", () => {
  const vents = new BreachTimeline();
  for (let k=0;k<4;k++) vents.add(1,mouth(k*4));
  expect(vents.active).toBe(3);
  for (let k=2;k<10;k++) vents.add(k,mouth(0));
  expect(vents.active).toBe(11);
  const lit=new Set<number>();
  for(let k=0;k<25;k++){
    let shots=0, visible=0;
    vents.frame(1,()=>true,(v,puff)=>{
      visible++;
      if (puff) { shots++; lit.add(v.index); }
    });
    expect(shots).toBeLessThanOrEqual(1);
    expect(visible).toBe(maxBreaches);
  }
  expect(lit.size).toBeGreaterThanOrEqual(5);
  expect(vents.active).toBe(11);
  vents.frame(0, (i)=>i!==1, (_, puff)=>expect(puff).toBe(false));
  expect(vents.active).toBe(8);
  vents.sync(2, []);
  expect(vents.active).toBe(7);
  vents.reset();
  const show=vi.fn();
  vents.frame(5,()=>true,show);
  expect(show).not.toHaveBeenCalled();
});
