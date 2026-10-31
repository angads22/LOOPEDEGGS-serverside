import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { founders } from "@/lib/photos"
import { cn } from "@/lib/utils"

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
        <Reveal className="mt-10 grid border-t sm:mt-14 md:grid-cols-3">
          {founders.map((f, i) => (
            <article key={f.name} className={cn("border-b py-8 md:border-b-0 md:pr-8", i > 0 && "md:border-l md:pl-8")}>
              <div className="flex items-center gap-4">
                <img src={f.image} srcSet={`${f.imageSmall} 160w, ${f.image} 320w`} sizes="64px" alt={f.name} width={320} height={320} loading="lazy" decoding="async" className="h-16 w-16 rounded-lg border object-cover" />
                <div>
                  <h3 className="text-xl">{f.name}</h3>
                  <p className="eyebrow mt-1 text-[0.72rem] text-primary">{f.designation}</p>
                </div>
              </div>
              <p className="mt-5 text-[0.95rem] text-muted-foreground">{bios[f.name]}</p>
            </article>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
