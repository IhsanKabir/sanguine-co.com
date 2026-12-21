# Bouquet builder: where each flower picture comes from

The builder at /build shows one cut-out per flower colour (`public/builder/flowers/`). The page
says the pictures show the type of flower; the real bouquet is photographed before it leaves.

- **Own:** the owner's photos (social-studio/builder-art/real).
- **Pexels and Unsplash:** free licences that allow use in a shop with no credit needed
  (pexels.com/license, unsplash.com/license). Owner's choice, 20 Dec 2026, until the owner's own
  photo of that flower replaces it. Never Pinterest or other shops' photos, even edited.

To replace one: cut out the owner's photo the same way (social-studio/tools/segment), save it
under the same name as WebP (longest side 400 px, gladiolus 640 px), and set its `source` to
`"own"` in `src/lib/builder/catalog.ts`.

| Picture | Source | Original |
|---|---|---|
| rose-red | own | |
| lily-white | own | |
| lily-pink | own | |
| gerbera-orange | own | |
| sunflower | own | |
| gladiolus-pink | own | |
| rose-pink | Pexels | https://www.pexels.com/photo/9005540/ |
| rose-blush | Pexels | https://www.pexels.com/photo/19292074/ |
| rose-white | Pexels | https://www.pexels.com/photo/8634917/ |
| rose-yellow | Pexels | https://www.pexels.com/photo/12778128/ |
| rose-peach | Pexels | https://www.pexels.com/photo/6904242/ |
| lily-blush | Pexels | https://www.pexels.com/photo/2375010/ |
| lily-stargazer | Unsplash | https://unsplash.com/photos/U5Bl72Brlhs |
| lily-orange | Unsplash | https://unsplash.com/photos/lKGNlIqjxY4 |
| gerbera-salmon | Pexels | https://www.pexels.com/photo/18703676/ |
| gerbera-white | Pexels | https://www.pexels.com/photo/5748292/ |
| gerbera-red | Pexels | https://www.pexels.com/photo/13182054/ |
| gerbera-yellow | Unsplash | https://unsplash.com/photos/uzDch05dzi0 |
| carnation-red | Unsplash | https://unsplash.com/photos/HFbe5tSrwBM |
| carnation-pink | Unsplash | https://unsplash.com/photos/TA1_QmZlY0Q |
| lisianthus-pink | Unsplash | https://unsplash.com/photos/9R50MIcVL0c |
| orchid-purple | Pexels | https://www.pexels.com/photo/14550544/ |

Still needed from the owner: Chandramollika, white and red gladiolus, white lisianthus.
Baby's breath and green leaves are drawn.
