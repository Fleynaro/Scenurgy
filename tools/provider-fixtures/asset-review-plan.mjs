const slug = /^[a-z0-9][a-z0-9-]{0,79}$/u;
const image = /^[a-z0-9][a-z0-9-]{0,159}\.(?:jpg|png)$/u;
const keys = new Set([
  "pack",
  "model",
  "preset",
  "file",
  "camera",
  "light",
  "quality",
  "geometryQuality",
  "context",
  "values",
]);

/** Admit only local catalog keys and finite camera/editor values; names
 * are basenames, never paths or module specifiers. Production subsequently
 * enforces the selected editor's real schema. */
export function readReviewPlan(raw) {
  if (
    !plain(raw) ||
    raw.version !== 1 ||
    Object.keys(raw).some((key) => key !== "version" && key !== "frames") ||
    !Array.isArray(raw.frames) ||
    !raw.frames.length ||
    raw.frames.length > 256
  )
    throw new Error("Review plan requires version 1 and 1–256 frames");
  const names = new Set();
  return raw.frames.map((row, i) => {
    const fail = () => new Error("Invalid or duplicate review frame at index " + i);
    if (!plain(row) || Object.keys(row).some((k) => !keys.has(k))) throw fail();
    const {
      pack,
      model,
      preset = 0,
      file,
      camera,
      light,
      quality = "standard",
      geometryQuality,
      context = true,
      values,
    } = row;
    if (
      typeof pack !== "string" ||
      !slug.test(pack) ||
      typeof model !== "string" ||
      !slug.test(model) ||
      typeof file !== "string" ||
      !image.test(file) ||
      names.has(file) ||
      !Number.isSafeInteger(preset) ||
      preset < 0 ||
      preset > 1023 ||
      !["eco", "standard", "hd", "ultra"].includes(quality) ||
      (geometryQuality !== undefined &&
        !["eco", "standard", "high", "ultra"].includes(geometryQuality)) ||
      typeof context !== "boolean" ||
      (light !== undefined && !["studio", "day", "night"].includes(light))
    )
      throw fail();
    if (
      camera !== undefined &&
      (!Array.isArray(camera) ||
        camera.length !== 7 ||
        !camera.every((n) => typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= 1e16) ||
        camera[6] <= 0.01 ||
        camera[6] >= Math.PI - 0.01 ||
        Math.hypot(camera[0] - camera[3], camera[1] - camera[4], camera[2] - camera[5]) < 0.015)
    )
      throw fail();
    if (
      values !== undefined &&
      (!plain(values) ||
        Object.keys(values).length > 512 ||
        Object.entries(values).some(
          ([key, value]) =>
            key === "__proto__" ||
            key === "prototype" ||
            key === "constructor" ||
            !(
              typeof value === "boolean" ||
              (typeof value === "number" && Number.isFinite(value)) ||
              (typeof value === "string" && value.length <= 16384)
            ),
        ))
    )
      throw fail();
    names.add(file);
    return {
      pack,
      model,
      preset,
      file,
      camera,
      ...(light !== undefined && { light }),
      quality,
      ...(geometryQuality !== undefined && { geometryQuality }),
      context,
      values,
    };
  });
}

function plain(value) {
  return (
    typeof value === "object" &&
    value !== null &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value))
  );
}

/** Bound the native comparison viewport (16:9), leaving the selected quality
 * tier free to apply its own physical pixel budget below that ceiling. */
export function reviewViewport(width = "1536") {
  if (typeof width !== "string" || !/^\d{3,4}$/u.test(width))
    throw new Error("Review viewport width must be a multiple of 16 between 640 and 2048");
  const w = Number(width);
  if (w < 640 || w > 2048 || w % 16)
    throw new Error("Review viewport width must be a multiple of 16 between 640 and 2048");
  return { width: w, height: (w / 16) * 9 };
}
