/** Stable ranges of the ship drawings. The Liberty iris is an inner layer
 * of the same aperture, not a second engine; it disappears at Far. */
export const cruiserDrives = Array.from({ length: 9 }, (_, i) => "drive-" + String(i));
export const cruiserIrises = cruiserDrives.map((part) => part + "-iris");
export const flagshipDrives = Array.from({ length: 4 }, (_, i) => "stern-drive-" + String(i));
