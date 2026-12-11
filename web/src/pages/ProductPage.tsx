import { Layout } from "@/components/Layout"
import { PhotoBand } from "@/components/PhotoBand"
import { Hero } from "@/components/sections/Hero"
import { Problem } from "@/components/sections/Problem"
import { Solution } from "@/components/sections/Solution"
import { HowItWorks } from "@/components/sections/HowItWorks"
import { Hub } from "@/components/sections/Hub"
import { Faq } from "@/components/sections/Faq"
import { Waitlist } from "@/components/sections/Waitlist"
import { photos, srcSets } from "@/lib/photos"

/**
 * The product: it opens with the incubator's scroll story (sealed, candling, dud removal,
 * hatch day), then the problem, the solution, a photo of the prototype, the 21-day hatch,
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
      {/* the real thing, between the render and the hatch. The photo is 1350px wide, so it
          keeps to the content column instead of running edge to edge. */}
      <PhotoBand caption="Fig. 03 · The current LifeLoop prototype" note="V3 in development" className="bg-surface pb-16 sm:pb-24 lg:pb-32">
        <img
          src={photos.product1200}
          srcSet={srcSets.product}
          sizes="(min-width: 1280px) 1216px, 100vw"
          width={1200}
          height={960}
          loading="lazy"
          decoding="async"
          alt="The LifeLoop prototype: green incubator chamber with clear dome and onboard control panel"
          className="aspect-[4/3] w-full rounded-xl border object-cover sm:aspect-[16/9]"
        />
      </PhotoBand>
      <HowItWorks />
      <Hub />
      <Faq />
      <Waitlist />
    </Layout>
  )
}
