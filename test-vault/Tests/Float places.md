*Where a floated picture may float (PAT-169). Each picture below asks to float right, but only the first is in a top-level paragraph. Reading view and Live Preview should agree: the first floats, the others show as ordinary pictures at Obsidian's own 200 px width (a floated picture ignores that width and would sit on the right).*

## Top-level paragraph: floats
![[sa-giraffes.jpg|pw:float=right,25]]
Giraffes at Satara. This paragraph is top level, so the picture floats beside it.

## In a list: does not float
- ![[peru-stairs.jpg|pw:float=right,25|200]]
- A second list item.

## In a quote: does not float
> ![[cuba-car-square.jpg|pw:float=right,25|200]]
> A quoted line.

## In a callout: does not float
> [!note] A note
> ![[sa-zebra.jpg|pw:float=right,25|200]]

## In a table: does not float

| Picture | Where |
| --- | --- |
| ![[sa-hornbill.jpg\|pw:float=right,25\|200]] | Kruger |

## In a link: does not float
[![[china-moon-gate.jpg|pw:float=right,25|200]]](https://obsidian.md)
