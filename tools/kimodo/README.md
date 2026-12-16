# NVIDIA Kimodo motion import

[Engineering tools](../README.md) · [Animation pack](../../asset-packs/animations/README.md) · [Motion SDK](../../packages/asset-sdk/motion.ts)

These offline tools bind SOMA-77 motion exported from [NVIDIA Kimodo](https://github.com/nv-tlabs/kimodo) to Scenurgy's Studio Human. The browser consumes an ordinary `MotionRequest`. It uses its existing worker, solver and renderer. Model files and environments live outside this repository.

## Convert a take

1. Run `node node_modules/vite-node/vite-node.mjs tools/kimodo/rig.ts rig.json` to export the default Models Human joint palette and stature into a scratch file. Use an absolute output path to keep it outside the checkout.
2. Supply a NumPy `.npz` archive with Kimodo's `global_rot_mats` and `posed_joints`. Include the corresponding `SOMASkeleton77().bone_order_names` and `SOMASkeleton77().neutral_joints` as `joint_names` and `bind_joints` respectively. The archive must contain one take with 2–512 frames and metre pivots in the same order as the proper rotation matrices.
3. Run `python tools/kimodo/retarget.py TAKE.npz rig.json SCORE.json --fps SOURCE_FPS --seed GENERATION_SEED` in an environment with NumPy and SciPy. Use **Models → Animations → Requirements JSON → Import JSON** to seek and play the result.

Both rigs use right-handed Y-up, +Z-forward metres. The retargeter maps anatomical roles, matches each target bind direction to its source direction by a minimum-twist rotation, and takes the parent-relative transform after calibration. Unkeyed twist and digit helpers inherit the installed hierarchy. Pose and root motion are independent tracks. Horizontal travel is anchored to the first frame, scaled by hip-to-toe reach, then stored relative to target stature. The lowest toe pivot approximates floor height and carries source clearance to the target legs. This is a preview alignment and has no shoe-sole constraint, dynamics, or collision guarantee. The existing human motion solver applies its angular bounds. Uniform samples include both endpoints. Piecewise-linear reduction stays within 0.005 radians per axis or 0.001 of stature before six-decimal value rounding.

Run `python -m unittest discover -s tools/kimodo -p '*_test.py'` for numeric alignment, key reduction and malformed-frame rejection. GPU generation and actual character playback must be verified separately from the converter.
