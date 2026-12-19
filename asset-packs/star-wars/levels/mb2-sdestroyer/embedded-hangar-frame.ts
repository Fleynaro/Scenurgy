/**
 * Measured dimensions of the western MB2 hangar and its new hull interface
 * in room-local metres. Positive Y is up, positive Z points inward. This
 * geometry-free carrier contract can be imported by physics/workers
 * without pulling the Levels survey or any mesh builders into their code.
 * The 200-source-unit personnel hatch sets the same 2.5 m unit conversion as
 * the donor; the larger flight aperture is the adaptation, not original data.
 */
const unit = 2.5 / 200;
export const mb2EmbeddedHangarSize = {
  width: (4088 - 664) * unit, height: (1472 - 8) * unit, depth: (4648 - 1040) * unit,
  openingWidth: 30, openingHeight: 12,
} as const;
