import { it, expect } from "vitest";
import { fields, defaults, parameters } from "@scenurgy/vehicles-pack/aircraft/parameters";
import { layout } from "@scenurgy/vehicles-pack/aircraft/layout";

it("owns every editor field once and rejects unknown designs, reversed intervals and bad steps", () => {
  expect(new Set(fields.map((f) => f.key)).size).toBe(fields.length);
  expect(fields.length).toBeGreaterThan(200);
  expect(parameters({})).toEqual(parameters(defaults));
  for (const source of [
    { span: NaN },
    { wingLayout: "none", tailType: "twinBoom" },
    { height: 0 },
    { design: "aircraft:v2" },
    { length: 3.001 },
    { windows: 1.5 },
    { gear: "float" },
    { flaps: false },
    { doorOpen: undefined },
    JSON.parse('{"__proto__":{}}') as unknown,
  ])
    expect(() => parameters(source)).toThrow();
  for (const field of fields) {
    if (field.kind === "range") {
      expect(() => parameters({ [field.key]: field.min })).not.toThrow();
      expect(() => parameters({ [field.key]: field.max })).not.toThrow();
    }
    for (const clause of field.visibleWhen ?? [])
      for (const [key, values] of Object.entries(clause))
        for (const v of values) expect(() => parameters({ [key]: v })).not.toThrow();
  }
});
it("fits changing propeller disks, bowed ends and wheel trucks in 128 independent drawings", () => {
  for (let i = 0; i < 128; i++) {
    const p = parameters({
      propulsion: "electric",
      engineMount: "nose",
      gear: "fixed",
      noseDrop: i - 55,
      propDiameter: 0.5 + i * 0.05,
      bogie: 1 + (i % 4),
      length: 4 + i * 0.1,
      tailLift: i - 40,
      noseLength: 5 + (i % 35),
    });
    const d = layout(p);
    expect(d.section(0).y).toBeGreaterThan(p.propDiameter / 2);
    for (let j = 0; j <= 240; j++) {
      const s = d.section(j / 240);
      if (!(s.y > s.ry && s.ry > 0 && s.rx > 0))
        throw Error("Buried or singular body at " + String(j));
    }
    expect(2.26 * d.radius * p.bogie).toBeLessThanOrEqual(0.24 * p.length + 1e-9);
    expect(d.z(0)).toBe(d.nose);
    expect(d.z(1)).toBe(d.tail);
  }
});
