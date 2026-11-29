# Auto-gallery: edge cases

## Blank line between images (opt-out): stays stacked
![[land-01.jpg]]

![[land-02.jpg]]

## pw:solo on one image: the other two form a gallery, solo image renders normally
![[land-01.jpg]]
![[port-01.jpg|pw:solo]]
![[sq-01.jpg]]
![[land-02.jpg]]

## Text in the same paragraph: no gallery
Some text right above the images.
![[land-01.jpg]]
![[land-02.jpg]]

## Text after the images: no gallery
![[land-01.jpg]]
![[land-02.jpg]]
Some text right below the images.

## Same line, separated by spaces (setting, default off)
![[land-01.jpg]] ![[land-02.jpg]] ![[port-01.jpg]]

## Standard Markdown image syntax
![first](images/land-01.jpg)
![second](images/port-01.jpg)
![third](images/sq-01.jpg)

## Mixed wikilink and Markdown embeds
![[land-01.jpg]]
![second](images/port-01.jpg)
![[sq-01.jpg]]

## Images wrapped in links: left alone
[![[land-01.jpg]]](https://example.com)
[![[land-02.jpg]]](https://example.com)

## With captions and parameters
![[land-01.jpg|A caption|pw:focus=30,20]]
![[port-01.jpg|pw:crop=1:1]]
![[sq-01.jpg|Only a caption]]

## Obsidian width parameter inside a gallery (ignored)
![[land-01.jpg|200]]
![[land-02.jpg|200]]

## Inside a list
- Item one
  ![[land-01.jpg]]
  ![[port-01.jpg]]
- Item two

## Inside a normal callout
> [!note] A note
> ![[land-01.jpg]]
> ![[land-02.jpg]]

## Inside a table cell (excluded)
| A | B |
|---|---|
| ![[land-01.jpg]] | ![[land-02.jpg]] |

## Missing image (placeholder cell)
![[land-01.jpg]]
![[does-not-exist.jpg]]
![[sq-01.jpg]]

## Very wide and very tall mix (row height cap)
![[pano-01.jpg]]
![[tall-01.jpg]]
![[pano-02.jpg]]
![[wide-01.jpg]]

## Two portraits only (height cap)
![[port-01.jpg]]
![[port-02.jpg]]
