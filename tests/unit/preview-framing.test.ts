import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Viewport } from "@babylonjs/core/Maths/math.viewport";
import { expect, test } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { framingRadius } from "../../apps/client/assets/preview/framing";

/** Babylon's actual matrix pipeline is the oracle. Portrait aspect, tall
 * furniture, near-flat floors and signed azimuths exercise different planes. */
test("fits all eight corners to the viewport with a tight margin", () => {
  for (let n = 0; n < 160; n++) {
    const size: Vec3 = [0.3 + (n % 13), 0.08 + ((n * 3) % 17) / 5, 0.19 + (n % 9)];
    const alpha = n * 0.47 - 9,
      beta = 0.13 + (n % 16) * 0.14;
    const aspect = 0.4 + (n % 8) * 0.35,
      fov = 0.4 + (n % 5) * 0.2;
    const radius = framingRadius(size, alpha, beta, fov, aspect);
    const eye = new Vector3(
      Math.cos(alpha) * Math.sin(beta),
      Math.cos(beta),
      Math.sin(alpha) * Math.sin(beta),
    ).scale(radius);
    const view = Matrix.LookAtRH(eye, Vector3.Zero(), Vector3.Up());
    const projection = Matrix.PerspectiveFovRH(fov, aspect, 0.01, 500);
    let limit = 0;
    for (let corner = 0; corner < 8; corner++) {
      const sign = (mask: number) => (corner & mask ? 0.5 : -0.5);
      const point = new Vector3(size[0] * sign(1), size[1] * sign(2), size[2] * sign(4));
      const screen = Vector3.Project(
        point,
        Matrix.Identity(),
        view.multiply(projection),
        new Viewport(0, 0, 1, 1),
      );
      expect(screen.z).toBeGreaterThan(0);
      expect(screen.z).toBeLessThan(1);
      limit = Math.max(limit, Math.abs(screen.x - 0.5), Math.abs(screen.y - 0.5));
    }
    // Requiring an actual limiting corner also catches an excessively distant
    // camera that happens to leave every object safely but illegibly in frame.
    expect(limit).toBeCloseTo(0.44, 4);
  }
});
