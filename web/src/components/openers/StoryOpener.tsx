import DecryptedText from "@/components/ui/decrypted-text"
import { photos, srcSets } from "@/lib/photos"

/** How the Story page opens: the headline beside one large photo of the provincial finals.
 *  The photo develops in behind a scan line when the page loads (CSS keyframes in index.css,
 *  so it also plays without JavaScript and goes still for reduced motion). */
export function StoryOpener() {
  return (
    <section id="top" className="relative overflow-hidden bg-ink text-on-ink">
      <div className="container-page pt-16">
        <div className="grid gap-10 py-14 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-12 lg:py-24">
          <div className="lg:col-span-5">
            <p className="eyebrow text-leaf-bright">
              {/* decodes like a scanner readout, as the hero's chapter labels do */}
              <DecryptedText text="Our story" animateOn="view" sequential speed={26} characters="ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789" encryptedClassName="opacity-50" />
            </p>
            <h1 className="mt-4 text-[clamp(2.4rem,6.5vw,4.5rem)] leading-[1] tracking-[-0.04em] text-on-ink">
              From a farm visit to <span className="text-leaf-bright">first in Ontario.</span>
            </h1>
            <p className="mt-5 max-w-md text-lg text-ink-muted">
              Three students from Milton, a real problem at a real farm, and a prototype that won the province.
            </p>
          </div>
          <figure className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-xl border border-white/10 bg-ink-2">
              <img
                src={photos.win1200}
                srcSet={srcSets.win}
                sizes="(min-width: 1280px) 700px, (min-width: 1024px) 56vw, 100vw"
                width={1200}
                height={900}
                alt="Every team at the provincial finals, with LifeLoop's incubator and the first-place award at the front"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                style={{ animationDelay: "0.3s" }}
                className="aspect-[4/3] w-full object-cover animate-[develop_1s_cubic-bezier(0.22,1,0.36,1)_both]"
              />
              {/* the scan line the image develops behind, like the candling beam */}
              <span
                aria-hidden="true"
                style={{ animationDelay: "0.3s" }}
                className="pointer-events-none absolute inset-x-0 h-px bg-leaf-bright shadow-[0_0_10px_rgba(124,194,90,0.9)] animate-[scanline_1s_cubic-bezier(0.22,1,0.36,1)_both]"
              />
            </div>
            <figcaption style={{ animationDelay: "0.9s" }} className="eyebrow mt-3 flex justify-between gap-4 text-ink-muted animate-[rise_0.6s_cubic-bezier(0.22,1,0.36,1)_both]">
              <span>Fig. 01 · The provincial finals</span>
              <span className="hidden sm:inline">First place, Ontario</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  )
}
