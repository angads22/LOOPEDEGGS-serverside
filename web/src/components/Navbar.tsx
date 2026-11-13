import { useEffect, useState } from "react"
import { AnimatePresence, motion, useScroll } from "motion/react"
import { Menu, Moon, Sun, X } from "lucide-react"

import { Logo } from "@/components/Logo"
import { ButtonLink } from "@/components/Button"
import { cn } from "@/lib/utils"

type NavLink = { href: string; label: string; page: string; section?: string }

// One stop per page, plus the team (eggOS is reachable from the product page and the footer)
const links: NavLink[] = [
  { href: "/product", label: "Product", page: "/product" },
  { href: "/story", label: "Story", page: "/story" },
  { href: "/story#team", label: "Team", page: "/story", section: "team" },
  { href: "/contact", label: "Contact", page: "/contact" },
]

export function Navbar({ page }: { page: string }) {
  // the section in the middle of the screen, so Team lights up as you reach it
  const [visible, setVisible] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { scrollYProgress } = useScroll()

  const sectionLinks = links.filter((l) => l.page === page && l.section)
  const isActive = (l: NavLink) =>
    l.page === page && (l.section ? l.section === visible : !sectionLinks.some((s) => s.section === visible))

  // Light is the designed default; dark is opt-in and remembered (applied before first paint
  // by the inline script in index.html and the other pages, which scripts/check-csp.mjs guards)
  const [dark, setDark] = useState(false)
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), [])
  const toggleTheme = () => {
    const next = !dark
    setDark(next)
    document.documentElement.classList.toggle("dark", next)
    try {
      localStorage.setItem("ll-theme", next ? "dark" : "light")
    } catch {
      /* private browsing: the choice just isn't remembered */
    }
  }

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && setVisible(e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" }
    )
    // <main> hydrates after the navbar (Layout's Suspense boundary). If React ever has to
    // re-create its content, watch the new sections rather than the removed ones.
    const observeSections = () => {
      observer.disconnect()
      document.querySelectorAll<HTMLElement>("main section[id]").forEach((s) => observer.observe(s))
    }
    observeSections()
    const main = document.getElementById("main")
    const remade = new MutationObserver(observeSections)
    if (main) remade.observe(main, { childList: true })
    const onScroll = () => setScrolled(window.scrollY > 16)
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      observer.disconnect()
      remade.disconnect()
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open])

  const home = page === "/"

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 border-b transition-[background-color,border-color] duration-300",
        scrolled || open ? "border-white/10 bg-ink/90 backdrop-blur-md" : "border-transparent bg-transparent"
      )}
    >
      <nav aria-label="Main" className="container-page flex h-16 items-center justify-between gap-4">
        <a href={home ? "#top" : "/"} data-logo aria-label={home ? "LifeLoop, back to top" : "LifeLoop, home"} className="flex min-h-11 items-center rounded">
          <Logo tone="ink" />
        </a>

        <ul className="hidden h-full items-center lg:flex">
          {links.map((link) => {
            const active = isActive(link)
            return (
              <li key={link.href} className="relative h-full">
                <a
                  href={link.href}
                  aria-current={active ? (link.section ? "location" : "page") : undefined}
                  className={cn(
                    "flex h-full items-center px-3.5 text-sm font-medium transition-colors duration-200",
                    active ? "text-on-ink" : "text-ink-muted hover:text-on-ink"
                  )}
                >
                  {link.label}
                </a>
                {active && (
                  <motion.span
                    layoutId="nav-active"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-x-3.5 -bottom-px h-0.5 bg-leaf-bright"
                  />
                )}
              </li>
            )
          })}
        </ul>

        <div className="flex items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
            title={dark ? "Light theme" : "Dark theme"}
            className="grid h-11 w-11 place-items-center rounded-lg text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-on-ink"
          >
            {dark ? <Sun className="h-[18px] w-[18px]" aria-hidden="true" /> : <Moon className="h-[18px] w-[18px]" aria-hidden="true" />}
          </button>
          <ButtonLink href="/#waitlist" variant="yolk" className="hidden min-h-9 px-4 py-1.5 text-sm sm:inline-flex">
            Join waitlist
          </ButtonLink>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? "Close menu" : "Open menu"}
            className="grid h-11 w-11 place-items-center rounded-lg text-on-ink transition-colors hover:bg-white/[0.08] lg:hidden"
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
          </button>
        </div>
      </nav>

      {/* how far down the page you are */}
      <motion.div aria-hidden="true" style={{ scaleX: scrollYProgress }} className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left bg-leaf-bright" />

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0, transition: { duration: 0.16 } }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="overflow-hidden border-t border-white/10 lg:hidden"
          >
            <ul className="container-page grid py-3">
              {links.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(link) ? (link.section ? "location" : "page") : undefined}
                    className={cn("block border-b border-white/[0.06] py-3.5 text-base font-medium", isActive(link) ? "text-leaf-bright" : "text-on-ink")}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li className="pt-4 pb-2">
                <ButtonLink href="/#waitlist" variant="yolk" onClick={() => setOpen(false)} className="w-full">
                  Join the waitlist
                </ButtonLink>
              </li>
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
