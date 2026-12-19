// Shared data only: the 1.x recipe knobs and profile equations keep their
// original semantic meaning. Neither edition imports the other's meshes.
export * from "./human/parameters";
export * from "./species/parameters";
export * from "./species/traits";
export * from "./species/profiles";
export { palette, finish } from "./human/materials";
export { speciesPalette } from "./species/materials";
export { equipmentOmitFields, neutralWardrobe, withHeadControl } from "./equipment/controls";
