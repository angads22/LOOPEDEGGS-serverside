import { ArrowRight } from "lucide-react"

import { ButtonLink } from "@/components/Button"
import { Reveal } from "@/components/Reveal"
import { SectionEyebrow } from "@/components/SectionHeader"
import { photos, srcSets } from "@/lib/photos"

/** The real prototype, straight after the hero's 3D model: the first photo on the home page. */
export function Prototype() {
  return (
    <section id="prototype" className="border-b py-16 sm:py-24 lg:py-32">
      <Reveal className="container-page grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
        <figure className="lg:col-span-7">
          <img
            src={photos.product1200}
            srcSet={srcSets.product}
            sizes="(min-width: 1280px) 682px, (min-width: 1024px) 55vw, 100vw"
            width={1200}
            height={960}
            loading="lazy"
            decoding="async"
            alt="The LifeLoop prototype: green incubator chamber with clear dome and onboard control panel"
            className="aspect-[5/4] w-full rounded-xl border object-cover"
          />
          <figcaption className="eyebrow mt-3 flex justify-between gap-4 text-muted-foreground">
            <span>Fig. 01 · The current prototype</span>
            <span className="hidden text-right sm:inline">V3 in development</span>
          </figcaption>
        </figure>
        <div className="lg:col-span-5">
          <SectionEyebrow index="01" label="The prototype" />
          <h2 className="mt-5 text-[clamp(2.1rem,4.2vw,3.4rem)]">Built, not just drawn</h2>
          <p className="mt-5 max-w-md text-lg text-muted-foreground">The model above is a render. This is the working prototype.</p>
          <ButtonLink href="/product" className="mt-8">
            See how it works
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </Reveal>
    </section>
  )
}
