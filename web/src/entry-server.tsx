import { StrictMode } from "react"
import { renderToString } from "react-dom/server"

import { pageFor, pages } from "./pages"

/** Used at build time (scripts/prerender.mjs) to prerender each page into static HTML. */
export function render(path: string) {
  const Page = pageFor(path).Component
  return renderToString(
    <StrictMode>
      <Page />
    </StrictMode>
  )
}

/** The pages to prerender, with the <head> text each one needs */
export const pageMeta = pages.map(({ path, file, title, description }) => ({ path, file, title, description }))
