# float

Floated, centred, cropped and captioned single pictures (`pw:float`, `pw:center`, `pw:crop`, `pw:captions`):

- styling a picture, in either view and on paper, and deciding again whether a float fits as its column changes width (`apply.ts`);
- the Reading view post-processor that finds these pictures and marks where a text wrap ends (`reading.ts`). `main.ts` registers it after the gallery one, so pictures already in a gallery are skipped.

- Not here: which pictures may float, be centred or be cropped, widths, the readable-line rule and the crop's position (`core/float.ts`); finding pictures in the editor (`livePreview/float.ts`); the CSS (`styles.css`).
- Depends on: `core/`, `gallery/` (reading drawn pictures), `dom.ts`.
- Used by: `livePreview/`, `main.ts`.
