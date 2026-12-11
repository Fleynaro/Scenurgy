# Player World input and authority

[Integration suites](../README.md) · [Player route](../../../apps/client/player/README.md)

Tests the ordinary public terrain gateway used by the player's typed form and raw director
JSON. Both modes have one normalized command hash. Real generation persists that hash only
after geometry checks. Wrong seed/frame/catalog, duplicate keys and unsupported requirements
never allocate substitute geometry or widen host authority. The [browser cases](../../browser/player-world.spec.ts)
test lazy launch, editing, cancellation and cold checkpoint resume.
