*Checks for PAT-122 to PAT-125. Undo afterwards, or restore this note.*

## A caption that is only a file name

Markdown images whose alt text is their file name, as Obsidian writes them when a picture is dropped in. Click a picture: the lightbox shows no caption. With the cursor on one of these lines, "Show the gallery or collage at the cursor in the image viewer" shows none either.

![sa-zebra.jpg](../images/sa-zebra.jpg)
![sa-giraffes.jpg](../images/sa-giraffes.jpg)
![Elephants at the water](../images/sa-elephants.jpg)

## Pictures that all stand alone

Two pictures that stay out of galleries, on consecutive lines. They sit as Obsidian draws them, with no extra space between them, in Live Preview and Reading view.

![[sa-river.jpg|pw:solo|260]]
![[sa-zebra.jpg|pw:solo|260]]

## A stand-alone picture next to a gallery

Here the paragraph has a gallery, so the stand-alone picture is spaced like the gallery.

![[sa-river.jpg|pw:solo|260]]
![[sa-zebra.jpg]]
![[sa-giraffes.jpg]]

## Collage height

Open this collage's settings and move Height: the preview follows.

> [!collage-3a]
> ![[china-pagoda.jpg]]
> ![[china-lanterns.jpg]]
> ![[china-moon-gate.jpg]]

## Code under a table

Put the cursor in the code below (its lines contain `|`) and run "Insert gallery": the new gallery goes after the code, not inside it (PAT-124).

| Place | Day |
| --- | --- |
| Kruger | 1 |
```
a | b
c | d
```

Text after the code.

## A selection over a plain quote

Select from the start of the quote to the end of the picture under it and run "Insert collage": the draft holds only the zebra; the quote keeps its giraffes (PAT-125).

> A quote with a picture
> ![[sa-giraffes.jpg]]

![[sa-zebra.jpg]]
