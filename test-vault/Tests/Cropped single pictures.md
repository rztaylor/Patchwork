# Cropped single pictures

Single pictures with `pw:crop` are shown at that shape, covering it, with `pw:focus` kept in view (PAT-147). Without Patchwork each one shows whole.

## Portrait cropped square, focus on the gate

![[china-moon-gate.jpg|The moon gate|pw:crop=3:4|pw:focus=89,50|pw:center]]

## Panorama cropped 3:2, focus at the left

![[china-forbidden-panorama.jpg|The Forbidden City|pw:crop=3:2|pw:focus=10,50]]

## Panorama cropped 3:2, focus at the right

![[china-forbidden-panorama.jpg|The Forbidden City|pw:crop=3:2|pw:focus=90,50]]

## Floated right, cropped 3:4

![[china-pagoda.jpg|The pagoda|pw:float=right,40|pw:crop=3:4|pw:focus=50,40]]
We climbed the pagoda in the late afternoon. The text of this paragraph wraps beside the picture in Reading view and print, and sits below it in Live Preview. The picture keeps its float width and takes the shape of its crop.

## Centred, with a width, cropped 16:9

![[china-moon-gate.jpg|pw:center|pw:crop=16:9|pw:focus=50,70|400]]

## Not cropped, for comparison

![[china-moon-gate.jpg|The moon gate whole|300]]

## A gallery: pw:crop stays a cell shape

![[china-lanterns.jpg|pw:crop=1:1]]
![[china-lion-dance.jpg]]
![[china-acrobats.jpg]]

## Captions in the note

On a floated picture: the text still flows beside the picture and its caption. Settings, Single picture captions, chooses underneath or overlaid. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.

![[china-lanterns.jpg|Lanterns over the garden path, hung for the autumn festival|pw:float=left,33|pw:captions]]

On a centred, cropped picture:

![[china-pagoda.jpg|The pagoda at dusk|pw:center|pw:crop=16:9|pw:captions|400]]
