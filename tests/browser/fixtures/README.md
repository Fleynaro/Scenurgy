# Portable browser inputs

[Mixed banks, seed 612915](scenurgy-standard-mixed-banks-612915.preset) contains the canonical output
of the normal Custom Preset codec for the [mixed-bank request](../../integration/player/mixed-banks.fixture.ts).
Its SHA-256 is `7f4a939831855ea08acd56f6f7d4f51966c9b2c66eb62d64618fd04487c32ebc`.

This is a portable request, not a World save or supplied mesh. The
[browser proof](../site-mixed-banks.spec.ts) uploads these bytes as a normal
`.json` file. The repository uses `.preset` so a formatter cannot change the
exact byte witness.
