import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { photos } from "@/lib/photos"

const effects = [
  { title: "Temperature spikes", text: "Opening the chamber swings the temperature and stresses the embryos." },
  { title: "Humidity loss", text: "Humidity drops the moment the lid opens." },
  { title: "Worse in winter", text: "Cold air makes every swing bigger." },
  { title: "Time consuming", text: "Candling, turning and checking by hand take hours." },
]

export function Problem() {
  return (
    <section id="problem" className="py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="01" label="The problem" title="The silent killer of hatch rates">
          Every time an incubator opens, its controlled environment swings, harming developing embryos.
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
              <p className="mt-3 text-lg text-muted-foreground">Farmers open the incubator and candle each egg by hand to pull the duds.</p>
            </Reveal>
            {/* what each opening costs, as a ruled list */}
            <Reveal>
              <dl className="mt-8 border-t sm:mt-10">
                {effects.map((e) => (
                  <div key={e.title} className="grid gap-1 border-b py-4 sm:grid-cols-[11.5rem_1fr] sm:gap-6 sm:py-5">
                    <dt className="font-semibold">{e.title}</dt>
                    <dd className="text-muted-foreground">{e.text}</dd>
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
