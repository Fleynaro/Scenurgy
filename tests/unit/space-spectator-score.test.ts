import { expect, it } from "vitest";
import { Milestones, milestoneText } from "../../apps/client/games/space/broadcast/score";

const alive = { disabled: false, integrity: 1, shield: 1 };
const lost = { disabled: true, integrity: 0, shield: 0 };
const critical = { disabled: false, integrity: 0.2, shield: 0 };
const shieldDown = { disabled: false, integrity: 1, shield: 0 };
const left = "Galactic Republic";
const right = "Separatist Alliance";
const names = ["Forward Lead", "Wing Leader", "Reserve", "Late Wing"];
const parts = [{ ally: true }, { ally: false }, { ally: true }, { ally: false }];

function shown(
  notice: ReturnType<Milestones["observe"]>,
  cast = parts,
) {
  return notice && milestoneText(notice, cast, names, left, right);
}

it("announces losses on both sides in the board's order regardless of actor order", () => {
  for (const reversed of [false, true]) {
    const cast = reversed ? [parts[1]!, parts[0]!] : parts;
    const row = new Milestones();
    expect(shown(row.observe([lost, lost, alive]), cast))
      .toBe("Ship losses: Galactic Republic −1 · Separatist Alliance −1");
  }
});

it("collects more than two new losses and counts only valid sides", () => {
  const row = new Milestones();
  expect(shown(row.observe([lost, lost, lost, lost])))
    .toBe("Ship losses: Galactic Republic −2 · Separatist Alliance −2");
  const clipped = new Milestones();
  expect(shown(clipped.observe([lost, lost, lost]), [parts[0]!, parts[0]!]))
    .toBe("Ship losses: Galactic Republic −2");
});

it("reports neither a repeated sample nor a restored unknown loss until reset", () => {
  const row = new Milestones();
  const first = shown(row.observe([lost, lost, alive]));
  expect(first).toBe("Ship losses: Galactic Republic −1 · Separatist Alliance −1");
  expect(row.observe([lost, lost, alive])).toBeUndefined();
  expect(row.observe([alive, alive, alive])).toBeUndefined();
  expect(row.observe([lost, lost, alive])).toBeUndefined();
  row.reset();
  expect(shown(row.observe([lost, lost, alive]))).toBe(first);
});

it("keeps named single notices and does not replay lower-priority suppressed notices", () => {
  const one = new Milestones();
  expect(shown(one.observe([shieldDown, lost, critical])))
    .toBe("Separatist Alliance  ·  Wing Leader  /  Ship lost");
  expect(one.observe([shieldDown, lost, critical])).toBeUndefined();
  expect(shown(one.observe([shieldDown, lost, lost])))
    .toBe("Galactic Republic  ·  Reserve  /  Ship lost");
});

it("preserves threshold progression and existing priority when losses are absent", () => {
  const row = new Milestones();
  expect(shown(row.observe([shieldDown, alive, alive]))).toBe("Galactic Republic  ·  Forward Lead  /  Shield down");
  expect(shown(row.observe([shieldDown, critical, shieldDown]))).toBe("Separatist Alliance  ·  Wing Leader  /  Critical hull");
  expect(row.observe([shieldDown, critical, shieldDown])).toBeUndefined();
});
