import { Plus } from "lucide-react"

import { SectionHeader } from "@/components/SectionHeader"

type Faq = { q: string; a: string; source?: { name: string; url: string } }

// Answers restate what the rest of the page says. The general incubation facts cite a
// university extension publication; LifeLoop's own days (candling on 7, 14 and 18, lockdown
// from 18) are the chicken settings in eggOS (eggos/profiles.py) and match the hatch ruler
// in sections/HowItWorks.tsx. Nothing here states a number LifeLoop has not published.
const faqs: Faq[] = [
  {
    q: "Do I ever have to open the incubator?",
    a: "No. Candling, turning, dud removal and monitoring all happen inside the sealed chamber. The first time you open it is hatch day.",
  },
  {
    q: "How does LifeLoop check each egg?",
    a: "A built-in camera candles every egg on schedule, and computer vision follows each embryo's development, all without opening the chamber.",
  },
  {
    q: "What is candling?",
    a: "Candling means shining a bright light through the shell to see what is inside: the web of blood vessels in a growing embryo, movement later in the cycle, or nothing at all in an egg that never started. Done by hand, it means lifting every egg out of the incubator. LifeLoop does it with a camera inside the sealed chamber.",
  },
  {
    q: "What happens to eggs that stop developing?",
    a: "LifeLoop flags non-viable eggs and removes them automatically, before rot can reach the healthy batch.",
  },
  {
    q: "How long does it take to hatch chicken eggs?",
    a: "About 21 days. Poultry extension guidance is to hold a forced-air incubator near 37.8 °C (100 °F), keep humidity around 58 to 60 percent for the first 18 days and raise it for the last three, and turn the eggs at least three times a day until day 18. LifeLoop handles the temperature, humidity and turning automatically, with the chamber shut. It candles on days 7, 14 and 18, and from day 18 (lockdown) it stops turning the eggs and raises the humidity for the hatch.",
    source: {
      name: "Mississippi State University Extension, Hatching Quality Chicks (P1182)",
      url: "https://extension.msstate.edu/publications/hatching-quality-chicks",
    },
  },
  {
    q: "Can I check on my eggs from my phone?",
    a: "Yes. eggOS runs on the incubator itself and opens on a phone, with or without Wi-Fi. It shows the hatch day, the temperature and humidity, and the candling photos. Accounts are at loopedeggs.ca/hub.",
  },
  {
    q: "When can I get one?",
    a: "LifeLoop V3 is in active development. Join the waitlist for first access, launch pricing and build updates. No spam, no obligation.",
  },
  {
    q: "Who's building LifeLoop?",
    a: "Three founders from Milton, Ontario: Angad Sandha, Aarnav Sehgal and Graylon Wawrzyniak. LifeLoop won first place at the Ontario AgRobotics provincial finals.",
  },
]

const answerText = (f: Faq) => (f.source ? `${f.a} Source: ${f.source.name}, ${f.source.url}` : f.a)

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: answerText(f) } })),
}

export function Faq() {
  return (
    <section id="faq" className="border-t py-16 sm:py-24 lg:py-32">
      {/* desktop: the title and one line in a side column, the questions beside it */}
      <div className="container-page grid gap-10 lg:grid-cols-12 lg:gap-12">
        <SectionHeader index="05" label="FAQ" title="Common questions" layout="aside" className="lg:col-span-4">
          Not answered here?{" "}
          <a href="/contact#contact" className="text-primary underline underline-offset-2">
            Send us a message
          </a>
          .
        </SectionHeader>
        <div className="border-t lg:col-span-8">
          {faqs.map((f) => (
            <details key={f.q} className="group border-b">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-6 py-4 text-lg font-semibold tracking-tight marker:hidden [&::-webkit-details-marker]:hidden">
                {f.q}
                <Plus className="h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
              </summary>
              <div className="max-w-2xl pb-6 text-muted-foreground">
                <p>{f.a}</p>
                {f.source && (
                  <p className="mt-3 text-sm">
                    Source:{" "}
                    <a href={f.source.url} className="text-primary underline underline-offset-2" target="_blank" rel="noopener noreferrer">
                      {f.source.name}
                    </a>
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
      </div>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </section>
  )
}
