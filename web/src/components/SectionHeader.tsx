import type { ReactNode } from "react"
import { Reveal } from "@/components/Reveal"
import { cn } from "@/lib/utils"

type Tone = "light" | "ink"

/** The mono line above a section title: "01 ── The problem". */
export function SectionEyebrow({ index, label, tone = "light" }: { index: string; label: string; tone?: Tone }) {
  const ink = tone === "ink"
  return (
    <p className={cn("eyebrow flex items-center gap-3", ink ? "text-ink-muted" : "text-muted-foreground")}>
      <span className={ink ? "text-leaf-bright" : "text-primary"}>{index}</span>
      <span aria-hidden="true" className="h-px w-8 bg-current opacity-40" />
      {label}
    </p>
  )
}

/**
 * Editorial section header: index and label, then the title and at most one short line.
 * Three arrangements, so the pages don't repeat one template all the way down:
 * "split" (title left, line right on desktop), "stack" (the line under the title) and
 * "aside" (a narrow column that sits beside the section's content; see sections/Faq.tsx).
 */
export function SectionHeader({
  index,
  label,
  title,
  children,
  tone = "light",
  layout = "split",
  className,
}: {
  index: string
  label: string
  title: ReactNode
  children?: ReactNode
  tone?: Tone
  layout?: "split" | "stack" | "aside"
  className?: string
}) {
  const ink = tone === "ink"
  const heading = <h2 className={cn("mt-5 text-[clamp(2.1rem,4.2vw,3.4rem)]", ink && "text-on-ink")}>{title}</h2>
  const lede = cn("text-lg", ink ? "text-ink-muted" : "text-muted-foreground")

  if (layout !== "split") {
    return (
      <Reveal className={cn("print:break-inside-avoid", className)}>
        <SectionEyebrow index={index} label={label} tone={tone} />
        {heading}
        {children && <p className={cn(lede, layout === "stack" ? "mt-5 max-w-2xl" : "mt-4 max-w-sm")}>{children}</p>}
      </Reveal>
    )
  }
  return (
    <Reveal className={cn("grid gap-6 lg:grid-cols-12 lg:items-end lg:gap-10 print:break-inside-avoid", className)}>
      <div className="lg:col-span-7">
        <SectionEyebrow index={index} label={label} tone={tone} />
        {heading}
      </div>
      {children && <p className={cn(lede, "lg:col-span-5 lg:pb-1")}>{children}</p>}
    </Reveal>
  )
}
