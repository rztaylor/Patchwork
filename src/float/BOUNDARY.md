# float

Floated, centred, cropped and captioned single pictures (`pw:float`, `pw:center`, `pw:crop`, `pw:captions`) on screen and on paper: styling a picture as floated while its column leaves a readable line beside it, re-deciding as columns change width, marking a Reading view while it holds a floated picture (and the paragraphs and table boxes where a text wrap ends) so the CSS can end wraps there, marking a picture as centred, showing a picture at its crop's shape aimed at its focus point, showing its caption under or over it, and the Reading view post-processor that finds these pictures in top-level paragraphs, skipping the places `NO_FLOAT_PLACES` in `core/float.ts` lists (as Live Preview does). It runs after the gallery post-processor, which `main.ts` registers first, so pictures already wrapped into a gallery are skipped.

- Not here: which lines and pictures may float, be centred or be cropped, widths, the readable-line rule and the crop's position (`core/float.ts`); finding pictures in the editor (`livePreview/float.ts`); the CSS (`styles.css`).
- Depends on: `core/`, `dom.ts`, and `gallery/embeds.ts` for reading drawn pictures.
