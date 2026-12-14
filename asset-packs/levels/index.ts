export { decodeLevel, baseFinish, doors, domains, profiles, limits } from "./plan/spec";
export type { Door, Finish, LevelIntent, Passage, Profile, Room } from "./plan/spec";
export { planLevel } from "./plan/search";
export type { LevelPlan } from "./plan/search";
export { station, divisions, point, slices, conflict } from "./plan/spatial";
export type { Aperture, Cell, Run, Socket, Slice } from "./plan/spatial";
export { levelModel, buildModule, address } from "./shell/assembly";

export { passageAttachment, matchPassageEndpoint } from "./plan/connection";

export { section } from "./shell/section";

export { mountGateControl } from "./shell/gate-mechanism";
export type { GateMount } from "./shell/gate-mechanism";
