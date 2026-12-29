# Oil Pixels identity

The first letter is a pixel oil drop. All lettering is drawn on a 103 by 17 grid. The artwork uses fixed shapes so the wordmark will display without downloading fonts.

| Where it appears | Asset |
| --- | --- |
| White backgrounds, sign-in, installation and package updates | [Dark lettering with teal and amber](../public/assets/oil-pixels-light.svg) |
| Navigation, documentation and presentation covers | [Light lettering with mint and amber](../public/assets/oil-pixels-dark.svg) |
| Single-color print | [Black](../public/assets/oil-pixels-black.svg) or [white](../public/assets/oil-pixels-white.svg) |
| Browser tab and compact app icon | [Oil drop](../public/assets/mark.svg) |

Preserve the aspect ratio and allow space around the edge of the design. Use the drop alone if the lettering would be too small. The standard 206 by 34 pixel size uses two display pixels per design unit.

## Maintenance

Edit the glyphs and color tables in [tools/wordmark.cjs](../tools/wordmark.cjs), then run `node tools/wordmark.cjs` from the repository root. The generator writes the five SVG files without external dependencies. Each character uses one row of the grid per string. Check both logo variants and the standalone icon. Publish the updated artwork with the sign-in page, installer, documentation, release slides and personal site.

The `Oil-Pixels-Logo.zip` release asset also includes transparent PNG files and previews for light and dark backgrounds.
