# Collage: mismatches and variants

## 3 images in a 4-image template (show 3 in nearest fit, badge in Live Preview)
> [!collage-4a]
> ![[land-01.jpg]]
> ![[port-01.jpg]]
> ![[sq-01.jpg]]

## 5 images in a 3-image template (never drop images)
> [!collage-3b]
> ![[land-01.jpg]]
> ![[port-01.jpg]]
> ![[sq-01.jpg]]
> ![[land-02.jpg]]
> ![[port-02.jpg]]

## Unknown template id (falls back to auto)
> [!collage-nope]
> ![[land-01.jpg]]
> ![[port-01.jpg]]
> ![[sq-01.jpg]]

## One image only
> [!collage]
> ![[land-01.jpg]]

## Eleven images
> [!collage]
> ![[land-01.jpg]]
> ![[port-01.jpg]]
> ![[sq-01.jpg]]
> ![[pano-01.jpg]]
> ![[land-02.jpg]]
> ![[port-02.jpg]]
> ![[sq-02.jpg]]
> ![[land-03.jpg]]
> ![[port-03.jpg]]
> ![[pano-02.jpg]]
> ![[tall-01.jpg]]

## Blank quote lines do not split
> [!collage]
> ![[land-01.jpg]]
>
> ![[port-01.jpg]]
>
> ![[sq-01.jpg]]

## Title and fold marker are ignored
> [!collage]- My trip to nowhere
> ![[land-01.jpg]]
> ![[port-01.jpg]]
> ![[sq-01.jpg]]

## Focus points
> [!collage-3b]
> ![[land-01.jpg|pw:focus=30,20]]
> ![[port-01.jpg|pw:focus=50,20]]
> ![[sq-01.jpg|pw:focus=30,20]]

## Caption and params in a collage
> [!collage]
> ![[land-01.jpg|Harbour at dawn]]
> ![[port-01.jpg|Market|pw:focus=50,0]]
> ![[sq-01.jpg]]

## Text mixed into a collage callout (images still collage)
> [!collage]
> Some words in the callout.
> ![[land-01.jpg]]
> ![[port-01.jpg]]
> ![[sq-01.jpg]]
