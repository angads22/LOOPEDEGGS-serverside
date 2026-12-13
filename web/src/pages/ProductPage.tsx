import { Layout } from "@/components/Layout"
import { Hero } from "@/components/sections/Hero"
import { Problem } from "@/components/sections/Problem"
import { Solution } from "@/components/sections/Solution"
import { HowItWorks } from "@/components/sections/HowItWorks"
import { Hub } from "@/components/sections/Hub"
import { Faq } from "@/components/sections/Faq"
import { Waitlist } from "@/components/sections/Waitlist"

/**
 * The product: it opens with the incubator's scroll story (sealed, candling, dud removal,
 * hatch day), then the problem, the solution (the real prototype, then a labelled render), the 21-day hatch,
 * eggOS and the FAQ.
 */
export function ProductPage() {
  return (
    <Layout page="/product">
      <Hero
        title={
          <>
            Built to stay <span className="text-leaf-bright">shut for 21 days.</span>
          </>
        }
        lede="Why opening an incubator costs hatch rates, what LifeLoop does about it, and how a cycle runs from day one to hatch day."
        pitchHref="/#pitch"
      />
      <Problem />
      <Solution />
      <HowItWorks />
      <Hub />
      <Faq />
      <Waitlist />
    </Layout>
  )
}
