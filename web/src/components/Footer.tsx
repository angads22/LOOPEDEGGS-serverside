import { Logo } from "@/components/Logo"
import { INSTAGRAM_URL } from "@/lib/photos"

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
const [y, m, d] = __BUILD_DATE__.split("-").map(Number)
const updated = `${MONTHS[m - 1]} ${d}, ${y}`

const columns = [
  {
    title: "Product",
    links: [
      { href: "/product#problem", label: "The problem" },
      { href: "/product#solution", label: "Solution" },
      { href: "/product#how-it-works", label: "How it works" },
      { href: "/product#hub", label: "eggOS" },
      { href: "/product#faq", label: "FAQ" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/story", label: "Our story" },
      { href: "/story#team", label: "Team" },
      { href: "/#pitch", label: "The pitch" },
      { href: "/#waitlist", label: "Join the waitlist" },
      { href: "/contact", label: "Investors" },
      { href: "/contact#contact", label: "Contact" },
    ],
  },
]

export function Footer() {
  return (
    <footer className="bg-ink text-on-ink">
      <div className="container-page grid grid-cols-2 gap-x-6 gap-y-10 py-14 md:grid-cols-12 md:gap-12 md:py-16">
        <div className="col-span-2 md:col-span-6">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 place-items-center rounded-xl bg-white p-1.5">
              <img src="/img/logo.png" alt="LifeLoop logo: a chick inside an egg wired with circuit traces" width={317} height={412} loading="lazy" decoding="async" className="h-11 w-auto" />
            </span>
            <Logo tone="ink" />
          </div>
          <p className="mt-5 max-w-sm text-ink-muted">The world's first fully automated small-scale egg incubator.</p>
          <p className="eyebrow mt-5 text-leaf-bright">Set it. Forget it.</p>
        </div>
        {columns.map((col) => (
          <div key={col.title} className="md:col-span-3">
            <h2 className="eyebrow text-ink-muted">{col.title}</h2>
            <ul className="mt-4 grid gap-1">
              {col.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} className="inline-flex min-h-11 items-center text-on-ink/85 transition-colors hover:text-leaf-bright">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-page flex flex-wrap items-center justify-between gap-3 py-5 text-sm text-ink-muted">
          <span className="flex flex-wrap gap-x-2">
            <span suppressHydrationWarning>© {new Date().getFullYear()} LifeLoop · loopedeggs.ca</span>
            <span aria-hidden="true" className="hidden sm:inline">·</span>
            <span className="whitespace-nowrap">
              Updated <time dateTime={__BUILD_DATE__}>{updated}</time>
            </span>
          </span>
          <nav aria-label="Legal and social" className="flex flex-wrap gap-x-5">
            <a href="/privacy" className="inline-flex min-h-11 items-center transition-colors hover:text-on-ink">Privacy</a>
            <a href="/terms" className="inline-flex min-h-11 items-center transition-colors hover:text-on-ink">Terms</a>
            <a href={INSTAGRAM_URL} target="_blank" rel="noopener" className="inline-flex min-h-11 items-center transition-colors hover:text-on-ink">
              Instagram · @lifeloop_tech
            </a>
          </nav>
        </div>
      </div>
    </footer>
  )
}
