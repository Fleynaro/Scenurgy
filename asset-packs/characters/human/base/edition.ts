/** Selection belongs to the verified installation, never to user input or
 * the serialized recipe. A private symbol also survives the spread of a
 * resolved Species record without erasing its own morphology symbol. */
const classic = Symbol("pre-Studio construction");

/** @param p - Job-local, resolved measurements.
 * @param studio - Installed 1.4 or a retained anatomical drawing.
 * @returns The inputs to the transient drawing only. */
export function proportions<T extends object>(p: T, studio: boolean): T {
  return studio ? p : { ...p, [classic]: true };
}

/** @param p - Admitted measurements for a drawing.
 * @returns Whether to fit to the two CC0 Studio sculpts. */
export const usesStudio = (p: object) => !(classic in p);
