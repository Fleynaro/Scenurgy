export type Point = [number, number, number];
export type Face = [number, number, number];
/** @param v - A decoded packed stream. @param i - Validated component or corner. */
export function at<T>(v:ArrayLike<T>,i:number):T {
  const item=v[i];
  if(item===undefined)throw RangeError("Eta-2 index outside its range");
  return item;
}
/** @param a - First vector. @param b - Second vector. */
export const sub=([a,b,c]:Point,[x,y,z]:Point):Point=>[a-x,b-y,c-z];
/** @param a - First vector. @param b - Second vector. */
export const dot=([a,b,c]:Point,[x,y,z]:Point):number=>a*x+b*y+c*z;
/** @param a - First tangent. @param b - Second tangent. */
export const cross=([a,b,c]:Point,[x,y,z]:Point):Point=>[b*z-c*y,c*x-a*z,a*y-b*x];
/** @param a - Triangle start. @param b - Next winding point. @param c - Last point. */
export const normal=(a:Point,b:Point,c:Point):Point=>cross(sub(b,a),sub(c,a));
/** @param p - Nondegenerate triangle normal in source space. */
export function unit([x,y,z]:Point):Point {const s=Math.hypot(x,y,z)||1;return [x/s,y/s,z/s];}

