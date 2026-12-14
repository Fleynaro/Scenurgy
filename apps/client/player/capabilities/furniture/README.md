# Operate a piece of furniture in World

[Player capabilities](../README.md) · [Certified furniture](../../../../../asset-packs/furniture/world/README.md) · [World controls](../../../../../apps/world-host/README.md#runtime-world-interactions)

Open **World → Dresser with interactions**. The tool selector initially shows
**Chest of drawers**. Change the piece to inspect another installation, such
as **Linen chest**, **Wardrobe**, **Drafting table** or **Sideboard**. Drafts stay separate when
you switch tools. Dimensions, counts and opening angles apply when you
generate. To move a part **after** generation, use its row above the viewport,
not the authoring form. Drag to orbit and scroll to zoom.

For the drawer example, set **Drawer tiers** to 4, **Small top drawers** to 4,
and **Lower columns** to 2. Generate, open the second small drawer, then choose
**Next interactions** and open the lower-right drawer. Keep the first
drawer at its original 23% extension. Save a checkpoint, close the page and
choose **Continue**. You can close either drawer without changing the other.

The same menu also handles hinges. Choose **Linen chest**, set **Lid angle**
to zero, generate and press **Open lid**. The camera keeps the whole lid
in view as it swings past vertical without shifting the observer.

![Babylon Player: the hinged lid of a linen chest at full travel](chest-open.png)

## Ownership and recovery

- [The menu](../furniture.player.ts) reads the pack's small field descriptions.
  A local selection chooses one installed catalog. Neither saved text nor a
  display name can supply a module or grant.
- [The shared fixture session](../rigid-fixture/README.md) rechecks an approved request at publication, then
  verifies the actual birth and binding, just as on recovery. The recipe,
  material buffers and child addresses remain unchanged during travel.
- [The shared panel](../../interaction-panel.ts) submits World.Interact to a
  child occurrence, not to a row number. Filter long lists by occurrence or
  control. The [clock](../../mechanism-motion.ts) replays the persisted track
  at the checkpoint tick. A writable continuation branches from that history;
  an ungranted recovery stays read-only.
- [The camera fit](../../../rendering/mechanism-frame.ts) covers each slide and
  the full signed hinge arc, including intermediate positions. This is visual
  inspection of one certified installation, **not** walking, inventory,
  collision between pieces or a conversion of previously saved static rooms.

If a command is refused, check the live World and its writer before retrying.
A missing editor or incompatible catalog must not silently open another piece.
An out-of-range dimension, fractional drawer count or off-step angle needs
correction before generation. A stale request must be reviewed again.

## Focused checks

The [Player integration test](../../../../../tests/integration/world/player-furniture.test.ts)
uses the real installed shapes and Babylon transforms to check the camera
envelope, stable buffers, independent siblings, admission and resumed poses.
The [browser exercise](../../../../../tests/browser/furniture-interactions.spec.ts)
captures the drawer and lid views in the Playwright output directory.

```sh
npx vitest run tests/integration/world/player-furniture.test.ts
npm run test:browser -- tests/browser/furniture-interactions.spec.ts --project=chromium-reference
```
