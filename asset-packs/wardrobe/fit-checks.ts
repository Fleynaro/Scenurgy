export { opticalRegistry } from "./imported/eyewear-wearable";
/** Narrow source geometry/coverage receipts for regression tests. */
export { shaftSections } from "./imported/shaft";
import shirt from "./imported/generated/male-casual01-shirt";
import jeans from "./imported/generated/male-casual01-jeans";
const decode = (raw: string) => new Uint16Array(Uint8Array.from(atob(raw), c => c.charCodeAt(0)).buffer);
export function casualTopology() {
  const collect = ({arr}: typeof shirt | typeof jeans) => ({
    faces: decode(arr.sourceFaces), vertices: decode(arr.sourceVertices), mask: decode(arr.mask),
  });
  return { shirt: collect(shirt), jeans: collect(jeans) };
}
