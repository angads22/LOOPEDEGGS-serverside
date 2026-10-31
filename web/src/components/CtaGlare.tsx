import { useEffect, useState, type ReactNode } from "react"

import GlareHover from "@/components/ui/glare-hover"
import { cn } from "@/lib/utils"

/**
 * A light sweep across a yolk call-to-action on hover or keyboard focus (React Bits
 * GlareHover). Only on devices with a mouse, switched on after load: touch screens
 * never hover, and the prerendered page stays lean.
 */
export function CtaGlare({ children, className }: { children: ReactNode; className?: string }) {
  const [hover, setHover] = useState(false)
  useEffect(() => setHover(window.matchMedia("(hover: hover) and (pointer: fine)").matches), [])

  if (!hover) return <div className={cn("inline-grid align-top", className)}>{children}</div>
  return (
    <GlareHover borderRadius="10px" glareColor="#ffffff" glareOpacity={0.45} glareSize={40} transitionDuration={750} className={className} style={{ borderWidth: 0 }}>
      {children}
    </GlareHover>
  )
}
