import { StrictMode } from "react"
import { createRoot, hydrateRoot } from "react-dom/client"

import "./index.css"
import { movedAnchors, normalizePath, pageFor } from "./pages"

const path = normalizePath(location.pathname)

// Links saved before the site was split into pages (loopedeggs.ca/#story) land on the
// home page; send them on to the section's new page
const moved = path === "/" && location.hash ? movedAnchors[location.hash.slice(1)] : undefined
if (moved) location.replace(moved)

const Page = pageFor(path).Component
const root = document.getElementById("root")!
const app = (
  <StrictMode>
    <Page />
  </StrictMode>
)

// The build prerenders each page into #root; hydrate it. (Plain render if it's empty, e.g. in dev.)
if (root.hasChildNodes()) hydrateRoot(root, app)
else createRoot(root).render(app)
