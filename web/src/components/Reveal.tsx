import type { ReactNode } from "react"

/**
 * Plain wrapper. Sections used to fade in on scroll; that was removed to keep
 * scroll animation to the one meaningful story in the hero.
 */
export function Reveal({ className, children }: { className?: string; children?: ReactNode }) {
  return <div className={className}>{children}</div>
}
