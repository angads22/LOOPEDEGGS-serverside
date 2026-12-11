import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * One wide photo between two sections, with its "Fig." caption: a pause between blocks
 * of text. `bleed` runs it edge to edge, and is only for a photo that stays sharp at
 * 1440px wide (the source is 1800px, so it stops growing there). Without it the photo
 * keeps to the content column. The caller passes the <img> or <picture>, with its width,
 * height, alt text and lazy loading.
 */
export function PhotoBand({
  bleed = false,
  caption,
  note,
  className,
  children,
}: {
  bleed?: boolean
  caption: string
  /** a second, shorter caption on the right, from 640px up */
  note?: string
  className?: string
  children: ReactNode
}) {
  return (
    <figure className={cn("print:break-inside-avoid", className)}>
      <div className={bleed ? "mx-auto max-w-[1800px]" : "container-page"}>{children}</div>
      <figcaption className="container-page">
        <span className="eyebrow flex justify-between gap-4 py-3 text-muted-foreground">
          <span>{caption}</span>
          {note && <span className="hidden text-right sm:inline">{note}</span>}
        </span>
      </figcaption>
    </figure>
  )
}
