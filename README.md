# Veyrcrest Academy

An illustrated, static companion site for Veyrcrest Academy and the world of Aevoria. Plain HTML, CSS and JavaScript: no build step, no framework, no server, nothing loaded from other sites.

## Put it online

Copy everything in this folder to the root of the `main` branch, replacing the old `index.html`, `data.js`, `app.js`, `immersive.js`, `style.css` and `immersive.css` (the last five are no longer used and can be deleted). GitHub Pages, set to `main` / root, serves it as it is. All paths are relative, so the `/Veyrcrest/` subpath works. `.nojekyll` tells Pages to serve the files untouched.

## Run it on your computer

The 3D map reads its terrain from an image file, which browsers block when a page is opened straight from disk. Start a small local server in this folder instead:

    python3 -m http.server 8000

Then open http://localhost:8000. Opened from disk, the site still works, with a flat map in place of the 3D one.

## Change things

| To change | Edit |
| --- | --- |
| Any lore, person, bond, place, rank or weapon | `js/data.js`, the single source for every page |
| The link back to your story | `storyUrl` at the top of `js/data.js`. While it is empty, the play buttons stay hidden |
| Where a city or region label sits on the map | `x` and `y` in `settlements` and `places` (map is 1500 wide, 960 high). Region name positions are in `LABEL` in `js/codex.js` |
| An armament picture | Put the file in a new folder, `assets/arms/`, then set that weapon's `art` in `js/data.js`, for example `"art":"seraph.webp"`. It then appears in the armoury, the bearer's dossier, the Zeniths page and the Abyss page. Tall pictures with a transparent background look best |
| Colours | The `[data-climate]` blocks at the top of `css/codex.css`, and `REALM` in `js/codex.js` for the cast journey |
| A character portrait | `assets/portraits/<id>.webp`, plus its crop in `assets/cards/` (540×720) and `assets/faces/` (180×180) |

## Links

`#home` `#academy` `#atlas` `#lore` `#cast` `#zeniths` `#armoury` `#houses` `#gods` `#bonds` `#abyss`

Deeper: `#atlas-zarev`, `#lore-divinity`, `#cast-solenne`, `#bonds-serya`, `#character-sahri`. Older links such as `#character/sahri`, `#factions`, `#deities` and `#relationships` still work.

## Accessibility and performance

Keyboard reaches every control. `/` opens search. Still mode in the footer turns off all motion and follows the visitor's system setting by default. Without WebGL the atlas, hero and haze fall back to images and gradients. Every map region and every bond also exists as a plain list.

## Artwork

- Supplied by the creator: the academy panorama and all 39 character portraits. The dusk and night academy scenes are relit versions of that panorama.
- Made for this site as 3D renderings: the world map, region scenes, academy halls, gates, crests, sigils and map cities. Treat these as proposed designs until approved. The four department crests follow the supplied emblem sheet.
- Supplied by the creator: illustrations of all nine named armaments, linked in `js/data.js` from `assets/arms/`. Original uploads are also retained at the repository root.
- The map's compass directions follow established lore. Coastlines, rivers, borders and exact positions are artistic.

## Fonts

Texturina, Grenze Gotisch, Alegreya and Cinzel, all under the SIL Open Font License 1.1, stored in `assets/fonts`.
