*Height limit for single pictures (Settings, Single pictures: "Limit the height of single pictures"). With it on, a single picture with no size of its own is no taller than the maximum and keeps its shape. Nothing in this note changes.*

## Portrait, no size: capped
![[sa-waterfall.jpg|The falls below the gorge]]

## Square, no size: capped
![[china-canal-square.jpg]]

## Landscape, no size: capped only where the column is wide enough to make it taller than the limit
![[sa-river.jpg]]

## Panorama, no size: unchanged
![[china-forbidden-panorama.jpg]]

## Portrait as a Markdown link: capped
![The lioness](images/sa-lioness.jpg)

## Portrait with a size of its own (|240): unchanged
![[peru-alley.jpg|240]]

## Floated portrait: unchanged
![[sa-giraffes.jpg|Giraffes|pw:float=right,35]]
Text beside the floated picture. The height limit never touches a floated picture: its width is set by pw:float and its height follows its shape.

## Gallery of portraits: unchanged
![[sa-baboon.jpg]]
![[sa-hornbill.jpg]]

## Portrait in a callout: capped
> [!note] A note callout
> ![[cuba-palacio.jpg]]

## Small image with only a height of its own (20 px): unchanged
<img alt="A green bar" height="20" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='1200'%3E%3Crect width='300' height='1200' fill='%232e7d32'/%3E%3C/svg%3E">

## Sized by a snippet: needs a CSS snippet
*A snippet cannot live in a note. To try these two, add a CSS snippet with `img.pw-test-avatar { width: 32px; height: 32px; }` and `img.pw-test-wide { width: 60%; }` and turn it on. Without the snippet both are plain tall pictures, capped like any other.*

A 32 px avatar: stays 32 px square, with the tall picture fitted inside it.

<img class="pw-test-avatar" alt="A disc on green" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='1800'%3E%3Crect width='600' height='1800' fill='%232e7d32'/%3E%3Ccircle cx='300' cy='900' r='250' fill='%23fff59d'/%3E%3C/svg%3E">

A width of 60% of the column: the box is that wide and no taller than the limit, and the whole picture is fitted inside it, so the disc stays round.

<img class="pw-test-wide" alt="A disc on green" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='1800'%3E%3Crect width='600' height='1800' fill='%232e7d32'/%3E%3Ccircle cx='300' cy='900' r='250' fill='%23fff59d'/%3E%3C/svg%3E">

## Hover preview: not limited
Hover over [[Cropped single pictures]] (hold Cmd or Ctrl in the editor): its pictures are as wide as the preview, whatever the limit.
