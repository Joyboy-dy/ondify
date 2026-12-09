# Brand

The brand of Ondify lives in the brandmark repository at `../ondify-brandmark` (relative to this
project). It is the only source for the logo, colours and fonts.

## Contract with brandmark

- Colours: the colour roles in `brand.json` and the exports in `identity/color/`
  (`colors.css`, `colors.json`). Map them to the design tokens (`:root`, dark only);
  components only use semantic tokens, never raw colours.
- Fonts: the files and licences in `identity/typography/fonts/`.
- Logos and icons: the official files in `identity/logo/` and `applications/` (favicons, app
  icons). Copy them; never re-draw, re-type or recolour a logo by hand.

## Applying a brand that arrives later

It is an ordinary feature: tokens, fonts, favicons and the welcome page, checked in the dark
theme, the only one. Keep the contrast of text, borders and focus rings at 3:1 or more.
