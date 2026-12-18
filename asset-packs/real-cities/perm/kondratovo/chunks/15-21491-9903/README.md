# Kondratovo southeast archive — 15/21491/9903

This directory owns the source-snapshot tiles for the east/south part of the
map catalog. It is **not** a game-streaming cell. Each city builder consumes its
one fixed geographic owner, retaining source positioning and nominal geometry
in Archive mode. The sibling [runtime cells](../../stream-data/README.md) are
compiled independently for camera streaming, not additional sources.

- [Kamaskaya and Kultura frontage](kama-frontages/README.md): seven separately cataloged, street-observed exteriors.
- [Southeast public frontages](southeast-public/README.md): four more independently identified owners, including two contiguous but distinct kiosks.
- `surveyed-houses/` has pinned residential exteriors. Where obscured or not reviewed, the archive rendering remains the authoritative fallback.

- [Kamskaya market forecourt](MARKET-FORECOURT.md): independently observed accessible paint and two virtual poses.

- [Kamskaya 1G frontage](observed-frontages/README.md): source-aligned main display and brick parking-side return.
