import { Clock, Droplets, Snowflake, Thermometer } from "lucide-react"

import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { photos } from "@/lib/photos"
import { cn } from "@/lib/utils"

const effects = [
  { icon: Thermometer, title: "Temperature spikes", text: "Opening the chamber causes rapid temperature swings that stress developing embryos." },
  { icon: Droplets, title: "Humidity loss", text: "Humidity, critical for development, drops the moment the lid opens." },
  { icon: Snowflake, title: "Worse in winter", text: "Cold ambient air amplifies fluctuations, making winter incubation especially high-risk." },
  { icon: Clock, title: "Time consuming", text: "Manual candling, turning, and monitoring consume hours of a farmer's valuable time." },
]

export function Problem() {
  return (
    <section id="problem" className="py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="01" label="The problem" title="The silent killer of hatch rates">
          Every time an incubator opens, its controlled environment swings, harming developing embryos. It's a quiet,
          overlooked problem that's cost small farmers hatch rates and hours of labour for decades.
        </SectionHeader>

        <div className="mt-10 grid gap-10 sm:mt-16 lg:grid-cols-12 lg:gap-12">
          <Reveal className="lg:col-span-5">
            <figure>
              <img
                src={photos.candling640}
                width={360}
                height={640}
                loading="lazy"
                decoding="async"
                alt="Testing an egg candler by hand next to the incubator"
                className="aspect-[4/3] w-full rounded-xl border object-cover lg:aspect-[4/5]"
              />
              <figcaption className="eyebrow mt-3 text-muted-foreground">Fig. 01 · Candling by hand</figcaption>
            </figure>
          </Reveal>

          <div className="lg:col-span-7">
            <Reveal>
              <h3 className="text-2xl">Candling requires opening</h3>
              <p className="mt-3 text-lg text-muted-foreground">
                To check development, farmers open the incubator and candle each egg by hand, then pull any non-viable
                ones before rot spreads to the batch. But every open disrupts the carefully controlled environment inside.
              </p>
            </Reveal>
            <Reveal>
              <dl className="mt-10 grid border-t sm:grid-cols-2">
                {effects.map((e, i) => (
                  <div key={e.title} className={cn("border-b py-6 sm:pr-6", i % 2 === 1 && "sm:border-l sm:pl-6")}>
                    <dt className="flex items-center gap-2.5 font-semibold">
                      <e.icon className="h-4 w-4 text-primary" strokeWidth={1.75} aria-hidden="true" />
                      {e.title}
                    </dt>
                    <dd className="mt-2 text-[0.95rem] text-muted-foreground">{e.text}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>
        </div>

        <Reveal className="mt-14 grid sm:mt-20 lg:grid-cols-12 lg:gap-12">
          <figure className="border-l-2 border-primary pl-6 lg:col-span-7 lg:col-start-6">
            <blockquote className="text-2xl font-medium tracking-tight text-foreground sm:text-3xl">
              “There are no solutions to this problem on the market at a non factory-farm scale.”
            </blockquote>
            <figcaption className="eyebrow mt-4 text-muted-foreground">Open Spaces Farms · Ontario community farm</figcaption>
          </figure>
        </Reveal>
      </div>
    </section>
  )
}
