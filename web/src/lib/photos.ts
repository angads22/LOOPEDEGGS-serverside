// Optimised WebP derivatives of the photos in /public/proof and /public/img
// (generated for this redesign). Imported so Vite fingerprints them.
import product1200 from "@/assets/photos/product-1200.webp"
import product800 from "@/assets/photos/product-800.webp"
import product480 from "@/assets/photos/product-480.webp"
import farm640 from "@/assets/photos/farm-640.webp"
import team1200 from "@/assets/photos/team-1200.webp"
import team800 from "@/assets/photos/team-800.webp"
import team480 from "@/assets/photos/team-480.webp"
import printing640 from "@/assets/photos/printing-640.webp"
import candling640 from "@/assets/photos/candling-640.webp"
import win1200 from "@/assets/photos/win-1200.webp"
import win800 from "@/assets/photos/win-800.webp"
import win480 from "@/assets/photos/win-480.webp"
import showcase1200 from "@/assets/photos/showcase-1200.webp"
import showcase800 from "@/assets/photos/showcase-800.webp"
import showcase480 from "@/assets/photos/showcase-480.webp"
import cad1200 from "@/assets/photos/cad-1200.webp"
import patent1600 from "@/assets/photos/patent-1600.webp"
// the founders, cropped wide (9:4) for the home page's photo band
import teamBand1800 from "@/assets/photos/team-band-1800.webp"
import teamBand1200 from "@/assets/photos/team-band-1200.webp"
// 4:3 crops of two portrait photos, for the "Go deeper" links
import farmCard960 from "@/assets/photos/farm-card-960.webp"
import farmCard480 from "@/assets/photos/farm-card-480.webp"
import showcaseCard960 from "@/assets/photos/showcase-card-960.webp"
import showcaseCard480 from "@/assets/photos/showcase-card-480.webp"
import angad from "@/assets/photos/angad-320.webp"
import aarnav from "@/assets/photos/aarnav-320.webp"
import graylon from "@/assets/photos/graylon-320.webp"
import angadSmall from "@/assets/photos/angad-160.webp"
import aarnavSmall from "@/assets/photos/aarnav-160.webp"
import graylonSmall from "@/assets/photos/graylon-160.webp"

export const photos = {
  product1200, product800, product480, farm640, team1200, team800, team480,
  printing640, candling640, win1200, win800, win480, showcase1200, showcase800, showcase480, cad1200, patent1600,
  teamBand1800, farmCard960, showcaseCard960,
}

/** srcset strings for the photos that come in several widths (showcase-1200 is a 900px-wide portrait) */
export const srcSets = {
  win: `${win480} 480w, ${win800} 800w, ${win1200} 1200w`,
  team: `${team480} 480w, ${team800} 800w, ${team1200} 1200w`,
  product: `${product480} 480w, ${product800} 800w, ${product1200} 1200w`,
  showcase: `${showcase480} 480w, ${showcase800} 800w, ${showcase1200} 900w`,
  teamBand: `${teamBand1200} 1200w, ${teamBand1800} 1800w`,
  farmCard: `${farmCard480} 480w, ${farmCard960} 960w`,
  showcaseCard: `${showcaseCard480} 480w, ${showcaseCard960} 960w`,
}

export const founders = [
  { id: 1, name: "Angad Sandha", designation: "Co-Founder", image: angad, imageSmall: angadSmall },
  { id: 2, name: "Aarnav Sehgal", designation: "Co-Founder", image: aarnav, imageSmall: aarnavSmall },
  { id: 3, name: "Graylon Wawrzyniak", designation: "Co-Founder", image: graylon, imageSmall: graylonSmall },
]

export const WAITLIST_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSfjHguW3GLpB89chm0E68mNEhBCuJlG_zdCA1at3V-Jk8-hZQ/viewform?usp=dialog"
export const INSTAGRAM_URL = "https://www.instagram.com/lifeloop_tech"
