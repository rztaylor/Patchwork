# float

Floated and centred pictures (`pw:float`, `pw:center`) on screen and on paper: styling a picture as floated while its column leaves a readable line beside it, re-deciding as columns change width, marking a picture as centred, and the Reading view post-processor that finds floated and centred pictures in top-level paragraphs.

- Not here: which lines and pictures may float or be centred, widths and the readable-line rule (`core/float.ts`); finding pictures in the editor (`livePreview/float.ts`); the CSS (`styles.css`).
- Depends on: `core/`, and `gallery/embeds.ts` for reading drawn pictures.
