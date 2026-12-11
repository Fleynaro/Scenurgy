# Player typography

[Player UI](../README.md) loads these WOFF2 files locally. DM Sans regular and bold set the controls, labels and main heading. Cormorant Garamond italic sets the menu's second display line. The system sans-serif, serif and monospace stacks in [shell.css](../shell.css) cover missing glyphs and font-load failures.

The bundled faces contain U+0020–00FF and U+2010–203A with kerning and ligatures. FontTools can reproduce the subsets from the respective regular, bold and regular italic TrueType sources with `pyftsubset --flavor=woff2 --unicodes=U+0020-00FF,U+2010-203A --layout-features=kern,liga`. Both families ship under the SIL Open Font License 1.1. [DM Sans license](DM-Sans-OFL.txt) · [Cormorant Garamond license](Cormorant-Garamond-OFL.txt).
