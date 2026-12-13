import { useState, type MouseEvent } from "react"
import { Play } from "lucide-react"

import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import poster640 from "@/assets/pitch-640.webp"
import poster1280 from "@/assets/pitch-1280.webp"

const VIDEO = "jG-UGwCI8TQ"

export function Pitch() {
  // YouTube's player is about a megabyte of scripts, so it loads only once someone presses play
  const [playing, setPlaying] = useState(false)
  const play = (e: MouseEvent<HTMLAnchorElement>) => {
    // a click meant for a new tab still opens the video on YouTube, as does any click without JavaScript
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    setPlaying(true)
  }
  return (
    <section id="pitch" className="py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="02" label="The pitch" title="Watch the pitch">
          The problem, the product, and where LifeLoop goes next, straight from the team.
        </SectionHeader>
        <Reveal className="mt-10 overflow-hidden rounded-2xl border bg-ink sm:mt-14 print:hidden">
          <div className="relative aspect-video">
            {playing ? (
              <iframe
                ref={(el) => el?.focus()}
                src={`https://www.youtube-nocookie.com/embed/${VIDEO}?rel=0&autoplay=1`}
                title="The LifeLoop pitch video"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
                className="absolute inset-0 h-full w-full"
              />
            ) : (
              <a href={`https://youtu.be/${VIDEO}`} onClick={play} className="group absolute inset-0 grid place-items-center focus-visible:-outline-offset-4">
                <img
                  src={poster1280}
                  srcSet={`${poster640} 640w, ${poster1280} 1280w`}
                  sizes="(min-width: 1280px) 1216px, 100vw"
                  width={1280}
                  height={720}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="relative grid size-16 place-items-center rounded-full bg-yolk text-ink transition-colors duration-200 group-hover:bg-yolk-hover sm:size-20">
                  <Play className="size-6 translate-x-0.5 fill-current sm:size-7" aria-hidden="true" />
                </span>
                <span className="sr-only">Play the pitch video</span>
              </a>
            )}
          </div>
        </Reveal>
        {/* on paper the player is dropped; give the address instead */}
        <p className="mt-6 hidden print:block">{`Watch the pitch video: https://youtu.be/${VIDEO}`}</p>
      </div>
    </section>
  )
}
