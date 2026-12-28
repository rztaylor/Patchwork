*Floated pictures (pw:float), written as trip-journal snippets. The text wraps beside them in Reading view and in Live Preview.*

## Right, default width (40%)
![[sa-giraffes.jpg|Giraffes at Satara|pw:float=right]]
We left camp before the gates opened and drove north towards Satara. Within twenty minutes a tower of giraffes crossed the road in front of us, unhurried, stopping to strip the acacias on the verge. Our guide switched the engine off and we sat in silence, listening to the leaves tear.

The light was still low and gold. By the time the last of them had wandered off into the bush, three other vehicles had stopped behind us, and nobody minded waiting. Later that morning we found a breakfast spot by the river and watched hippos surface and sink again, over and over, as if they had nowhere else to be. The text keeps wrapping beside the picture until a heading or another block ends it.

## Left, 30%, caption and an Obsidian width that is ignored
![[peru-stairs.jpg|Stairs in Arequipa|300|pw:float=left,30]]
Arequipa is built from sillar, a pale volcanic stone, and the whole centre glows white in the afternoon. We climbed every staircase we could find. This one led up to a roof terrace with a view of Misti, the volcano that looks over the city, and a café that sold nothing but lemonade and queso helado.

The bare number 300 is Obsidian's own width. On a floated picture it is ignored: the number after the comma in pw:float sets the size as a share of the column.

## Text in the same paragraph as the picture
![[cuba-car-square.jpg|pw:float=right,35]]
Havana's old cars are not a show put on for visitors. They are taxis, family cars and delivery vans, kept running for seventy years with parts machined in back yards. This paragraph starts on the line straight after the picture, with no blank line, so the picture and the text share one paragraph, and the text still wraps.

## Two floated pictures one after another
![[sa-zebra.jpg|pw:float=left,25]]
The first picture floats left, and this short paragraph sits beside it.

![[sa-hornbill.jpg|pw:float=right,25]]
The second picture floats right. It starts below the first one, never beside it, so the text between them is never squeezed into a thin strip.

## A list beside a picture
![[sa-hornbill.jpg|pw:float=left,30]]
The bullets and indents stay clear of the picture.

- One item that is long enough to wrap onto a second line beside the picture
- Two
	- Nested under two
1. Numbered

## Text on the picture's own line
![[sa-zebra.jpg|pw:float=right,25]] This text follows the picture on the same line, and wraps beside it.

## Wrap ends at an underlined heading
![[china-pagoda.jpg|pw:float=left,30]]
A short paragraph beside the pagoda.

An underlined heading
---
It starts below the picture.

## Wrap ends at a table
![[china-moon-gate.jpg|pw:float=right,30]]
A short paragraph beside the moon gate. The table below starts under the picture.

| Garden | Visited |
| --- | --- |
| Humble Administrator's Garden | Day 2 |
| Lingering Garden | Day 3 |

## Wrap ends at a code block
![[china-pagoda.jpg|pw:float=left,30]]
A short paragraph beside the pagoda.

```
Day 2: Suzhou, North Temple Pagoda
```

## Wrap ends at a quote
![[cuba-palacio.jpg|pw:float=right,25]]
A short paragraph beside the palace.

> The guidebook said the palace was closed. It was open.

## Wrap ends at a gallery
![[peru-silencio.jpg|pw:float=left,25]]
A short paragraph before a gallery. The gallery starts below the picture, at the full width.

![[peru-lagoon.jpg]]
![[peru-oasis-trees.jpg]]
![[peru-cloister.jpg]]

## Wrap ends at a collage
![[sa-baboon.jpg|pw:float=right,25]]
A short paragraph before a collage.

> [!collage]
> ![[sa-elephants.jpg]]
> ![[sa-zebras.jpg]]
> ![[sa-river.jpg]]

## Wrap ends at a picture that does not float
![[sa-lioness.jpg|pw:float=left,25]]
A short paragraph before an ordinary picture.

![[sa-canyon.jpg]]

## Wrap ends at a callout
![[sa-hornbill.jpg|pw:float=left,25]]
A short paragraph before a callout.

> [!note] A note
> The callout starts below the picture, at the full width.

## A list beside a floated picture
![[sa-zebra.jpg|pw:float=left,25]]
A short paragraph, then a list that sits beside the picture with its bullets clear of it.

- First item
- Second item
- Third item

## A quote and code inside a list do not end the wrap

![[sa-zebra.jpg|pw:float=right,35]]
- Best light at the waterhole
  > Be there before six.
- Camera settings that worked
  ```text
  1/1000 s, f/5.6, ISO 400
  ```
- Bring a second battery

## Wrap ends at a horizontal rule
![[peru-alley.jpg|pw:float=right,25]]
A short paragraph before a rule.

---

## Largest width (60%) and an out-of-range value (90, clamped to 60)
![[china-canal-arch.jpg|pw:float=left,90]]
At 60% only a narrow column of text is left beside the picture. Narrow the window and, once less than about sixteen characters' width of text would fit, the picture stops floating and shows as an ordinary picture.

## A floated picture in a run of images leaves the gallery
![[sa-elephants.jpg]]
![[sa-buffalo.jpg|pw:float=right,25]]
![[sa-river.jpg]]
![[sa-zebras.jpg]]

The buffalo leaves the run and floats on its own, as with pw:solo. The elephants, now alone before it, show as an ordinary picture; the river and the zebras after it still form a gallery.

## Ignored: a bad value
![[cuba-ministerio.jpg|pw:float=up,30]]
pw:float=up is not left or right, so this picture is shown as an ordinary picture.

## A bad width keeps the side
![[sa-rhino-square.jpg|pw:float=right,wide]]
pw:float=right,wide has a width that is not a number, so the picture floats right at the default width.

## Ignored: in a list
- A list item with a picture:
  ![[peru-dunes.jpg|pw:float=right,30]]
- Another item.

## Ignored: in a callout
> [!note] A note
> ![[china-turtle.jpg|pw:float=right,30]]
> Text in the callout.

## Ignored: in a table
| Picture | Note |
| --- | --- |
| ![[cuba-car.jpg\|pw:float=right]] | A picture in a table cell. |

## Ignored: wrapped in a link
[![[sa-gorge.jpg|pw:float=right,30]]](https://example.com)
A picture inside a link is left alone.

## Markdown image syntax
![Waterfall|pw:float=right,30](images/sa-waterfall.jpg)
Standard Markdown embeds float too. The parameters go in the alt text, after a pipe, just like the wikilink form.
