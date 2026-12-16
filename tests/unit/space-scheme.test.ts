import { expect, it, vi } from "vitest";
import { FlightInputs } from "../../apps/client/games/space/controls";
import { SpaceFlight } from "../../apps/client/games/space/physics";
import { loadFlightScheme, saveFlightScheme } from "../../apps/client/games/space/scheme";

it("preserves roll and maps either layout to exactly the same physical trajectory", () => {
  const modern = new FlightInputs();
  const classic = new FlightInputs("legacy");
  const make = () => new SpaceFlight([{
    id: "player", position: { x: 0, y: 0, z: 0 }, half: { x: 2, y: 1, z: 5 },
    profile: { thrust: 80, speedLimit: 140, turnRate: 1.5, mass: 1, emission: { period: 0.1 } },
  }]);
  const first = make();
  const second = make();
  expect(modern.lookKey).toBe("KeyL");
  expect(classic.lookKey).toBe("KeyZ");
  expect(modern.key("ShiftLeft", true)).toBe(false);
  const dt = 1 / 120;
  for (const [a,b] of [
    ["KeyW","KeyW"],["KeyA","KeyA"],["Space","ShiftRight"],["KeyD","KeyD"],["KeyS","Space"],
  ] as const) {
    modern.key(a,true);
    classic.key(b,true);
    for (const input of [modern,classic]) {
      input.steer(0.034,-0.008,0.29);
      const roll = a === "KeyA" ? -1 : a === "KeyD" ? 1 : 0;
      expect(input.sample()).toMatchObject({ roll, boost: a === "Space", brake: a === "KeyS" });
    }
    for (let i=0;i<45;++i) {
      const x=modern.sample(dt,1.5), y=classic.sample(dt,1.5);
      expect(x).toEqual(y);
      first.step(dt,x);
      second.step(dt,y);
    }
    expect(first.sample()).toEqual(second.sample());
    modern.key(a,false);
    classic.key(b,false);
  }
});

it("does not replay a held brake or pending look as a new throttle command", () => {
  const input=new FlightInputs("legacy");
  input.press("rollRight",true);
  input.key("Space",true);
  input.steer(0.12,-0.06);
  input.setScheme("squadrons");
  expect(input.sample(1/120,1)).toMatchObject({
    roll:0, yaw:0, pitch:0, throttle:0, boost:false, brake:false,
  });
  input.key("Space",true);
  expect(input.sample().boost).toBe(true);
  input.key("KeyS",true);
  expect(input.sample()).toMatchObject({ throttle:0, boost:false, brake:true });
});

it("saves the per-game layout and supports blocked or invalid storage", () => {
  const data = new Map<string,string>();
  try {
    vi.stubGlobal("localStorage",{
      getItem:(key:string)=>data.get(key),
      setItem:(key:string,value:string)=>data.set(key,value),
    });
    expect(loadFlightScheme()).toBe("squadrons");
    saveFlightScheme("legacy");
    expect(loadFlightScheme()).toBe("legacy");
    for (const key of data.keys()) data.set(key,"unknown");
    expect(loadFlightScheme()).toBe("squadrons");
    vi.stubGlobal("localStorage",null);
    expect(()=>saveFlightScheme("legacy")).not.toThrow();
    expect(loadFlightScheme()).toBe("squadrons");
  } finally {
    vi.unstubAllGlobals();
  }
});
