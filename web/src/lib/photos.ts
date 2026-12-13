// Optimised WebP derivatives of the photos in /public/proof and /public/img
// (generated for this redesign). Imported so Vite fingerprints them.
import product1200 from "@/assets/photos/product-1200.webp"
import product800 from "@/assets/photos/product-800.webp"
import product480 from "@/assets/photos/product-480.webp"
import team1200 from "@/assets/photos/team-1200.webp"
import team800 from "@/assets/photos/team-800.webp"
import team480 from "@/assets/photos/team-480.webp"
import candling640 from "@/assets/photos/candling-640.webp"
import win1200 from "@/assets/photos/win-1200.webp"
import win800 from "@/assets/photos/win-800.webp"
import win480 from "@/assets/photos/win-480.webp"
import showcase1200 from "@/assets/photos/showcase-1200.webp"
import showcase800 from "@/assets/photos/showcase-800.webp"
import showcase480 from "@/assets/photos/showcase-480.webp"
import patent1600 from "@/assets/photos/patent-1600.webp"
// the founders, cropped wide (9:4) for the home page's photo band
import teamBand1800 from "@/assets/photos/team-band-1800.webp"
import teamBand1200 from "@/assets/photos/team-band-1200.webp"
// 4:3 crops of two portrait photos, for the "Go deeper" links
import farmCard960 from "@/assets/photos/farm-card-960.webp"
import farmCard480 from "@/assets/photos/farm-card-480.webp"
import showcaseCard960 from "@/assets/photos/showcase-card-960.webp"
import showcaseCard480 from "@/assets/photos/showcase-card-480.webp"
// cut by scripts/photos.py: 4:3 crops for the story's timeline, the founders in a frame
// of the pitch video, and three close-ups of the prototype photo
import printingCard960 from "@/assets/photos/printing-card-960.webp"
import printingCard480 from "@/assets/photos/printing-card-480.webp"
import cadCard640 from "@/assets/photos/cad-card-640.webp"
import teamCard960 from "@/assets/photos/team-card-960.webp"
import teamCard480 from "@/assets/photos/team-card-480.webp"
import foundersStairs960 from "@/assets/photos/founders-stairs-960.webp"
import foundersStairs640 from "@/assets/photos/founders-stairs-640.webp"
import detailPanel600 from "@/assets/photos/detail-panel-600.webp"
import detailPanel320 from "@/assets/photos/detail-panel-320.webp"
import detailTray760 from "@/assets/photos/detail-tray-760.webp"
import detailTray320 from "@/assets/photos/detail-tray-320.webp"
import detailPort520 from "@/assets/photos/detail-port-520.webp"
import detailPort320 from "@/assets/photos/detail-port-320.webp"
import angad from "@/assets/photos/angad-320.webp"
import aarnav from "@/assets/photos/aarnav-320.webp"
import graylon from "@/assets/photos/graylon-320.webp"
import angadSmall from "@/assets/photos/angad-160.webp"
import aarnavSmall from "@/assets/photos/aarnav-160.webp"
import graylonSmall from "@/assets/photos/graylon-160.webp"

export const photos = {
  product1200, product800, product480, team1200, team800, team480,
  candling640, win1200, win800, win480, showcase1200, showcase800, showcase480, patent1600,
  teamBand1800, farmCard960, showcaseCard960,
  printingCard960, cadCard640, teamCard960, foundersStairs960, detailPanel600, detailTray760, detailPort520,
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
  printingCard: `${printingCard480} 480w, ${printingCard960} 960w`,
  teamCard: `${teamCard480} 480w, ${teamCard960} 960w`,
  foundersStairs: `${foundersStairs640} 640w, ${foundersStairs960} 960w`,
  detailPanel: `${detailPanel320} 320w, ${detailPanel600} 600w`,
  detailTray: `${detailTray320} 320w, ${detailTray760} 760w`,
  detailPort: `${detailPort320} 320w, ${detailPort520} 520w`,
}

export const founders = [
  { id: 1, name: "Angad Sandha", designation: "Co-Founder", image: angad, imageSmall: angadSmall },
  { id: 2, name: "Aarnav Sehgal", designation: "Co-Founder", image: aarnav, imageSmall: aarnavSmall },
  { id: 3, name: "Graylon Wawrzyniak", designation: "Co-Founder", image: graylon, imageSmall: graylonSmall },
]

export const WAITLIST_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLSfjHguW3GLpB89chm0E68mNEhBCuJlG_zdCA1at3V-Jk8-hZQ/viewform?usp=dialog"
export const INSTAGRAM_URL = "https://www.instagram.com/lifeloop_tech"
