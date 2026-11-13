import { ArrowUpRight } from "lucide-react"
import { ButtonLink } from "@/components/Button"
import { CtaGlare } from "@/components/CtaGlare"
import { Reveal } from "@/components/Reveal"
import { WAITLIST_URL } from "@/lib/photos"

export function Waitlist() {
  return (
    <section id="waitlist" className="py-12 sm:py-16 lg:py-24">
      <div className="container-page">
        {/* --ring: the site's focus ring is this panel's own green, so inside it the ring is white */}
        <Reveal className="grid gap-10 rounded-2xl bg-brand print:break-inside-avoid px-6 py-12 text-on-brand [--ring:var(--on-brand)] sm:px-10 lg:grid-cols-12 lg:items-end lg:px-14 lg:py-16">
          <div className="lg:col-span-8">
            <p className="eyebrow text-on-brand">Early access · LifeLoop V3</p>
            <h2 className="mt-5 text-[clamp(2.2rem,4.6vw,3.8rem)] tracking-[-0.035em] text-on-brand">Join the LifeLoop waitlist</h2>
            <p className="mt-5 max-w-xl text-lg text-on-brand">
              LifeLoop V3 is in active development. Reserve your spot to get first access, launch pricing, and build updates
              as we ship. No spam, no obligation.
            </p>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="hidden text-lg font-semibold print:block">Join at loopedeggs.ca/#waitlist</p>
            <CtaGlare className="w-full sm:w-auto print:hidden">
              <ButtonLink href={WAITLIST_URL} target="_blank" rel="noopener" variant="yolk" className="w-full px-6 py-3 text-base">
                Apply for the waitlist
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">(opens a Google Form in a new tab)</span>
              </ButtonLink>
            </CtaGlare>
            <p className="eyebrow mt-3 text-[0.72rem] leading-relaxed text-on-brand">
              Takes under a minute&nbsp;· Google Form&nbsp;·{" "}
              <a href="/privacy" className="underline underline-offset-2">
                Privacy
              </a>
            </p>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
