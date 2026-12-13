import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { founders, photos, srcSets } from "@/lib/photos"

const bios: Record<string, string> = {
  "Angad Sandha":
    "Honours student across software and mechanical systems, leading everything from control code to the eggOS cloud. Works at a kennel, so the animal side is first-hand.",
  "Aarnav Sehgal":
    "A hardware tinkerer whose past builds include a rocket and an RC car. He turns LifeLoop's mechanical ideas into working machines.",
  "Graylon Wawrzyniak":
    "Robotics and coding leader, and founder of STEMroots, a student-run nonprofit bringing free STEM workshops into local classrooms.",
}

export function Team() {
  return (
    <section id="team" className="border-t py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="02" label="Team" title="Meet the team">
          The builders behind LifeLoop: engineers and tinkerers who like solving real, physical problems.
        </SectionHeader>
        <Reveal className="mt-10 grid gap-10 sm:mt-14 lg:grid-cols-12 lg:gap-12">
          <figure className="lg:col-span-5">
            <img
              src={photos.foundersStairs960}
              srcSet={srcSets.foundersStairs}
              sizes="(min-width: 1280px) 482px, (min-width: 1024px) 40vw, 100vw"
              width={960}
              height={720}
              loading="lazy"
              decoding="async"
              alt="The three LifeLoop founders in suits, sitting on a staircase"
              className="aspect-[4/3] w-full rounded-xl border object-cover"
            />
            <figcaption className="eyebrow mt-3 text-muted-foreground">Fig. 08 · The three of us, from the pitch video</figcaption>
          </figure>
          <div className="border-t lg:col-span-7">
            {founders.map((f) => (
              <article key={f.name} className="grid grid-cols-[4rem_1fr] gap-x-5 border-b py-6 sm:grid-cols-[5rem_1fr] sm:gap-x-6">
                <img src={f.image} srcSet={`${f.imageSmall} 160w, ${f.image} 320w`} sizes="80px" alt={`Portrait of ${f.name}`} width={320} height={320} loading="lazy" decoding="async" className="aspect-square w-full rounded-lg border object-cover" />
                <div>
                  <h3 className="text-xl">{f.name}</h3>
                  <p className="eyebrow mt-1 text-[0.72rem] text-primary">{f.designation}</p>
                  <p className="mt-3 max-w-xl text-[0.95rem] text-muted-foreground">{bios[f.name]}</p>
                </div>
              </article>
            ))}
          </div>
        </Reveal>
      </div>
    </section>
  )
}
