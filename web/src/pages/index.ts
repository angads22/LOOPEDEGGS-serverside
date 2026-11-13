import type { ComponentType } from "react"

import { ContactPage } from "./ContactPage"
import { HomePage } from "./HomePage"
import { ProductPage } from "./ProductPage"
import { StoryPage } from "./StoryPage"

/**
 * The site's pages. scripts/prerender.mjs renders each one into public/<file> and
 * server.js serves it at <path> (it keeps the same list of clean URLs). In the browser,
 * src/main.tsx picks the page from location.pathname. The home page's <head> text lives
 * in index.html; the other pages get theirs from here.
 */
export type PageDef = {
  path: string
  file: string
  title: string
  description: string
  Component: ComponentType
}

export const pages: PageDef[] = [
  {
    path: "/",
    file: "index.html",
    title: "LifeLoop: The egg incubator that candles itself",
    description:
      "LifeLoop is an automated egg incubator for small farms. It candles, turns and sorts every egg inside a sealed chamber, so you hatch more chicks with less work.",
    Component: HomePage,
  },
  {
    path: "/product",
    file: "product.html",
    title: "How LifeLoop works · LifeLoop",
    description:
      "Why opening an incubator costs hatch rates, and how LifeLoop candles, turns and sorts every egg inside a sealed chamber for 21 days. Plus eggOS and the FAQ.",
    Component: ProductPage,
  },
  {
    path: "/story",
    file: "story.html",
    title: "Our story · LifeLoop",
    description:
      "How three students from Milton, Ontario found a real problem at a real farm, built the LifeLoop incubator, and won first place at the Ontario AgRobotics finals.",
    Component: StoryPage,
  },
  {
    path: "/contact",
    file: "contact.html",
    title: "Get involved · LifeLoop",
    description:
      "LifeLoop V3 is in development. We're looking for funding, experienced advice and the right introductions. Send the founders a message.",
    Component: ContactPage,
  },
]

/** "/product", "/product/", "/product.html" and "/Product" are the same page (and /index.html is
 *  the home page). The server answers an address in any case, so the browser has to agree. */
export function normalizePath(pathname: string) {
  const path = pathname.toLowerCase().replace(/\.html$/, "").replace(/\/+$/, "")
  return path === "" || path === "/index" ? "/" : path
}

export function pageFor(pathname: string) {
  const path = normalizePath(pathname)
  return pages.find((p) => p.path === path) ?? pages[0]
}

/** Sections that lived on the home page before the split, for links saved back then (loopedeggs.ca/#story) */
export const movedAnchors: Record<string, string> = {
  problem: "/product#problem",
  solution: "/product#solution",
  "how-it-works": "/product#how-it-works",
  hub: "/product#hub",
  faq: "/product#faq",
  story: "/story#story",
  team: "/story#team",
  invest: "/contact#invest",
  contact: "/contact#contact",
}
