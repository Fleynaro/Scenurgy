"""Independent numerical tests for bind alignment and sampled curve preservation."""

import unittest

import numpy as np

from retarget import align, curves, retarget


class RetargetTests(unittest.TestCase):
    """Check scaled, mirrored and antiparallel segments without a model download."""

    def test_bind_alignment_maps_the_axis_without_stretching(self):
        for a, b in (([2, 1, 0], [1, -1, 4]), ([-3, 0, 0], [4, 0, 0]), ([0, 2, 0], [0, 3, 0])):
            with self.subTest(a=a, b=b):
                result = align(a, b)
                np.testing.assert_allclose(result @ a / np.linalg.norm(a), b / np.linalg.norm(b), atol=1e-10)
                np.testing.assert_allclose(result.T @ result, np.eye(3), atol=1e-10)
                self.assertAlmostEqual(np.linalg.det(result), 1)
        with self.assertRaises(ValueError):
            align([0, 0, 0], [1, 0, 0])

    def test_linear_curves_preserve_endpoints_and_bound_error(self):
        t = np.linspace(0, 1, 120)
        samples = np.stack([2 * t, np.cos(3 * t), np.sin(14 * t)], axis=1)
        for signal, reference in zip(curves(samples, 0.005), samples.T, strict=True):
            times, values = np.array(signal["keys"]).T
            self.assertEqual((times[0], times[-1]), (0, 1))
            self.assertLess(np.max(abs(np.interp(t, times, values) - reference)), 0.005001)
        self.assertEqual(len(curves(samples, 0.005)[0]["keys"]), 2)

    def test_rejects_an_invalid_motion_frame(self):
        with self.assertRaisesRegex(ValueError, "Invalid SOMA motion"):
            retarget(
                {"joint_names": ["Hips"], "bind_joints": np.zeros((1, 3)),
                 "global_rot_mats": np.zeros((1, 1, 3, 3)), "posed_joints": np.zeros((1, 1, 3))},
                {"stature": 1.8}, 30, 1,
            )


if __name__ == "__main__":
    unittest.main()
