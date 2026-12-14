import { Engine } from "@babylonjs/core/Engines/engine";
import "@babylonjs/core/Engines/Extensions/engine.views";

/** A display surface can never change its context type. The caller must
 * remount a fresh canvas if it switches back to direct presentation. */
export class BufferedUnavailable extends Error {
  override name = "BufferedUnavailable";
}

/** Own one hidden drawing buffer, not a second scene or a queue of bitmaps.
 * WebGL paints the same pixels as Direct. The *next* tick can expose them
 * to the page only once its nonblocking fence has signalled. This matters on
 * software compositors which read an attached WebGL canvas synchronously. */
export function output(canvas: HTMLCanvasElement, buffered: boolean) {
  const target = buffered ? document.createElement("canvas") : canvas;
  const engine = new Engine(target, true, { preserveDrawingBuffer: true, stencil: false });
  try {
    const gl = engine.webGLVersion >= 2 ? target.getContext("webgl2") : null;
    const sink =
      buffered && gl && typeof gl.fenceSync === "function" ? canvas.getContext("2d") : null;
    if (buffered && !sink)
      throw new BufferedUnavailable("Buffered presentation requires WebGL2 and a 2D canvas.");
    if (sink) engine.inputElement = canvas;
    let pending = false;
    return {
      engine,
      gl,
      get pending() {
        return pending;
      },
      resize(scale: number) {
        engine.setHardwareScalingLevel(1 / scale);
        if (!sink) {
          engine.resize();
          return;
        }
        const width = Math.max(1, Math.floor(canvas.clientWidth * scale)),
          height = Math.max(1, Math.floor(canvas.clientHeight * scale));
        // Never clear a finished frame just because ResizeObserver repeated its dimensions.
        if (target.width === width && target.height === height) return;
        pending = false;
        engine.setSize(width, height);
      },
      submit(fenced: boolean) {
        if (!sink) return;
        if (!fenced) throw new BufferedUnavailable("The GPU could not fence this frame.");
        pending = true;
        // Detached canvases cannot count on composition to flush commands.
        engine.flushFramebuffer();
      },
      present(acknowledged: boolean) {
        if (!pending || !sink) return;
        if (!acknowledged)
          throw new BufferedUnavailable("No completion signal for the buffered frame.");
        if (canvas.width !== target.width) canvas.width = target.width;
        if (canvas.height !== target.height) canvas.height = target.height;
        sink.globalCompositeOperation = "copy";
        sink.drawImage(target, 0, 0);
        pending = false;
      },
    };
  } catch (error) {
    engine.dispose();
    throw error;
  }
}
