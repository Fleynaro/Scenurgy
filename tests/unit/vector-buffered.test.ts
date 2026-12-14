import { afterEach, expect, it, vi } from "vitest";
import { PresentationQueue } from "../../apps/client/generation/pacing";
import { output, BufferedUnavailable } from "../../apps/client/generation/buffered";

const gpu = vi.hoisted(() => ({
  flush: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
  gl: { fenceSync: vi.fn() },
}));
vi.mock("@babylonjs/core/Engines/Extensions/engine.views", () => ({}));
vi.mock("@babylonjs/core/Engines/engine", () => ({
  Engine: class {
    constructor(readonly element: HTMLCanvasElement) {}
    webGLVersion = 2;
    flushFramebuffer = gpu.flush;
    resize = gpu.resize;
    dispose = gpu.dispose;
    setHardwareScalingLevel = vi.fn();
    setSize(width: number, height: number) {
      Object.assign(this.element, { width, height });
    }
  },
}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function screen(unsupported = false) {
  const ctx = { drawImage: vi.fn(), globalCompositeOperation: "" };
  const target = { width: 300, height: 150, getContext: () => gpu.gl };
  const visible = {
    width: 300,
    height: 150,
    clientWidth: 900,
    clientHeight: 409,
    getContext: (kind: string) => (kind === "2d" ? (unsupported ? null : ctx) : gpu.gl),
  };
  const createElement = vi.fn(() => target);
  vi.stubGlobal("document", { createElement });
  return { ctx, target, visible, canvas: visible as unknown as HTMLCanvasElement, createElement };
}

it("does not allocate a second canvas, flush, or copy in Direct", () => {
  const { canvas, createElement, ctx } = screen();
  const view = output(canvas, false);
  view.resize(1);
  view.submit(true);
  view.present(true);
  expect(createElement).not.toHaveBeenCalled();
  expect(gpu.resize).toHaveBeenCalledOnce();
  expect(gpu.flush).not.toHaveBeenCalled();
  expect(ctx.drawImage).not.toHaveBeenCalled();
  expect(view.pending).toBe(false);
});
it("copies only a submitted frame once, without scaling, using the visible input surface", () => {
  const { ctx, canvas, target } = screen();
  const view = output(canvas, true);
  expect(view.engine.inputElement).toBe(canvas);
  view.resize(1);
  expect(target).toMatchObject({ width: 900, height: 409 });
  view.submit(true);
  expect(gpu.flush).toHaveBeenCalledOnce();
  expect(ctx.drawImage).not.toHaveBeenCalled();
  view.resize(1);
  expect(view.pending).toBe(true);
  view.present(true);
  view.present(true);
  expect(ctx.globalCompositeOperation).toBe("copy");
  expect(ctx.drawImage).toHaveBeenCalledOnce();
  expect(ctx.drawImage).toHaveBeenCalledWith(target, 0, 0);
  expect(canvas).toMatchObject({ width: 900, height: 409 });
  expect(view.pending).toBe(false);
});
it("never replaces a good image with a stale pre-resize buffer", () => {
  const { ctx, canvas, visible } = screen();
  const view = output(canvas, true);
  view.resize(1);
  view.submit(true);
  view.present(true);
  visible.clientWidth = 700;
  view.submit(true);
  view.resize(1);
  view.present(true);
  expect(canvas.width).toBe(900);
  expect(ctx.drawImage).toHaveBeenCalledOnce();
  view.submit(true);
  view.present(true);
  expect(canvas.width).toBe(700);
});
it("cleans up the GPU if the display has no supported copy target", () => {
  const { canvas } = screen(true);
  expect(() => output(canvas, true)).toThrow(BufferedUnavailable);
  expect(gpu.dispose).toHaveBeenCalledOnce();
});

function transfer() {
  const { ctx, canvas } = screen();
  const view = output(canvas, true);
  const gl = {
    CONDITION_SATISFIED: 0x911c,
    ALREADY_SIGNALED: 0x911a,
    WAIT_FAILED: 0x911d,
    TIMEOUT_EXPIRED: 0x911b,
    SYNC_GPU_COMMANDS_COMPLETE: 0x9117,
    fenceSync: vi.fn((): object | null => ({})),
    isContextLost: vi.fn(() => false),
    clientWaitSync: vi.fn(() => 0x911b),
    deleteSync: vi.fn(),
  };
  const queue = new PresentationQueue(gl as unknown as WebGL2RenderingContext);
  const poll = () => {
    const acknowledged = queue.poll(1);
    if (view.pending && queue.clear) view.present(acknowledged);
  };
  return {
    gl,
    ctx,
    poll,
    submit: () => {
      view.submit(queue.submit(0));
    },
  };
}

it("cannot copy or flush when a driver refuses the synchronization object", () => {
  const { gl, ctx, submit } = transfer();
  gl.fenceSync.mockReturnValue(null);
  expect(submit).toThrow(BufferedUnavailable);
  expect(ctx.drawImage).not.toHaveBeenCalled();
  expect(gpu.flush).not.toHaveBeenCalled();
});

it.each(["context lost", "WAIT_FAILED"])(
  "never blits on an empty but failed queue: %s",
  (reason) => {
    const { gl, ctx, submit, poll } = transfer();
    submit();
    poll();
    expect(ctx.drawImage).not.toHaveBeenCalled();
    if (reason === "context lost") gl.isContextLost.mockReturnValue(true);
    else gl.clientWaitSync.mockReturnValue(gl.WAIT_FAILED);
    expect(poll).toThrow(BufferedUnavailable);
    expect(ctx.drawImage).not.toHaveBeenCalled();
  },
);
it("copies once only after an actual positive signal", () => {
  const { gl, ctx, submit, poll } = transfer();
  submit();
  poll();
  expect(ctx.drawImage).not.toHaveBeenCalled();
  gl.clientWaitSync.mockReturnValue(gl.ALREADY_SIGNALED);
  poll();
  poll();
  expect(ctx.drawImage).toHaveBeenCalledOnce();
});
