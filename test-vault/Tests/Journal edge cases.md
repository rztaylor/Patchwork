*Layout edge cases, written as trip-journal snippets.*

## Blank line between images (opt-out): stays stacked
![[china-pagoda.jpg]]

![[china-forbidden-hall.jpg]]

## pw:solo on one image: the other photos form a gallery
![[sa-elephants.jpg]]
![[sa-giraffes.jpg|pw:solo]]
![[sa-zebras.jpg]]
![[sa-river.jpg]]

## Text in the same paragraph: no gallery
We reached the viewpoint just before sunset.
![[peru-lagoon.jpg]]
![[peru-dunes.jpg]]

## Text after the images: no gallery
![[cuba-capitolio.jpg]]
![[cuba-palacio.jpg]]
Photographed on the first morning.

## Same line, separated by spaces (setting, default off)
![[china-pagoda.jpg]] ![[china-moon-gate.jpg]] ![[china-canal-arch.jpg]]

## Standard Markdown image syntax
![Zebras at the waterhole](images/sa-zebras.jpg)
![Giraffes](images/sa-giraffes.jpg)
![Elephants](images/sa-elephants.jpg)

## Mixed wikilink and Markdown embeds
![[peru-cloister.jpg]]
![Dunes](images/peru-dunes.jpg)
![[peru-lagoon.jpg]]

## Images wrapped in links: left alone
[![[cuba-car.jpg]]](https://example.com)
[![[cuba-capitolio.jpg]]](https://example.com)

## With captions and parameters
![[china-pagoda.jpg|Garden pavilion|pw:focus=30,20]]
![[china-moon-gate.jpg|pw:crop=1:1]]
![[china-lion-dance.jpg|Lion dance, Shanghai]]

## Obsidian width parameter inside a gallery (ignored)
![[sa-river.jpg|200]]
![[sa-elephants.jpg|200]]

## Inside a list
- Day one
  ![[china-pagoda.jpg]]
  ![[china-moon-gate.jpg]]
- Day two

## Inside a normal callout
> [!note] Trip note
> ![[peru-lagoon.jpg]]
> ![[peru-dunes.jpg]]

## Inside a table cell (excluded)
| Before | After |
|---|---|
| ![[china-canal-arch.jpg]] | ![[china-canal-square.jpg]] |

## Missing image (placeholder cell)
![[sa-river.jpg]]
![[does-not-exist.jpg]]
![[sa-zebras.jpg]]

## Very wide and very tall mix (row height cap)
![[china-forbidden-panorama.jpg]]
![[sa-waterfall.jpg]]
![[peru-oasis-panorama.jpg]]
![[sa-giraffes.jpg]]

## Two portraits only (height cap)
![[sa-lioness.jpg]]
![[peru-silencio.jpg]]

## Row gap: five mixed images, 3 over 2 (vertical gap must equal the horizontal gap)
![[sa-waterfall.jpg]]
![[sa-river.jpg]]
![[sa-elephants.jpg]]
![[sa-zebras.jpg]]
![[sa-giraffes.jpg|pw:focus=50,44]]

## Two galleries back to back (separated by one blank line and a paragraph)
![[china-pagoda.jpg]]
![[china-lion-dance.jpg]]

Second gallery follows after a line of text.

![[peru-lagoon.jpg]]
![[peru-cloister.jpg]]

## Collage: mismatches and variants

### 3 images in a 4-image template
> [!collage-4a]
> ![[china-pagoda.jpg]]
> ![[cuba-capitolio.jpg]]
> ![[sa-rhino-square.jpg]]

### 5 images in a 3-image template (never drop images)
> [!collage-3b]
> ![[china-pagoda.jpg]]
> ![[cuba-capitolio.jpg]]
> ![[sa-rhino-square.jpg]]
> ![[sa-river.jpg]]
> ![[peru-dunes.jpg]]

### Unknown template id (falls back to auto)
> [!collage-nope]
> ![[china-pagoda.jpg]]
> ![[cuba-capitolio.jpg]]
> ![[sa-rhino-square.jpg]]

### One image only
> [!collage]
> ![[peru-lagoon.jpg]]

### Blank quote lines do not split
> [!collage]
> ![[china-pagoda.jpg]]
>
> ![[cuba-capitolio.jpg]]
>
> ![[sa-rhino-square.jpg]]

### Title and fold marker are ignored
> [!collage]- My trip to nowhere
> ![[china-pagoda.jpg]]
> ![[cuba-capitolio.jpg]]
> ![[sa-rhino-square.jpg]]

### Upper-case type, own settings and an open fold
> [!COLLAGE-3B|pw:gap=12 pw:radius=0]+ Upper case header
> ![[china-pagoda.jpg]]
> ![[cuba-capitolio.jpg]]
> ![[sa-rhino-square.jpg]]

### Markdown syntax and Obsidian width in a collage
> [!collage]
> ![Dunes|pw:focus=10,90](images/peru-dunes.jpg)
> ![[sa-zebras.jpg|200]]
> ![[sa-rhino-square.jpg]]

### Text mixed into a collage callout (images still collage)
> [!collage]
> Some words in the callout.
> ![[china-pagoda.jpg]]
> ![[cuba-capitolio.jpg]]
> ![[sa-rhino-square.jpg]]
