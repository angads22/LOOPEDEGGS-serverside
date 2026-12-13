import { Layout } from "@/components/Layout"
import { PhotoBand } from "@/components/PhotoBand"
import { Hero } from "@/components/sections/Hero"
import { Credentials } from "@/components/sections/Credentials"
import { Prototype } from "@/components/sections/Prototype"
import { Pitch } from "@/components/sections/Pitch"
import { Proof } from "@/components/sections/Proof"
import { Explore } from "@/components/sections/Explore"
import { Waitlist } from "@/components/sections/Waitlist"
import { photos, srcSets } from "@/lib/photos"

/** Home: the hero's scroll story, the real prototype, the founders in one wide photo, the pitch video, the proof, then where to go next. */
export function HomePage() {
  return (
    <Layout page="/">
      <Hero />
      <Credentials />
      <Prototype />
      {/* the one photo on the site that is wide enough to run edge to edge: a 9:4 crop of the
          1800px original from 768px up, the whole 4:3 photo cropped a little on phones */}
      <PhotoBand bleed caption="Fig. 02 · The LifeLoop team with the first-place plaque" note="Milton, Ontario" className="border-b">
        <picture>
          <source media="(min-width: 768px)" srcSet={srcSets.teamBand} sizes="(min-width: 1800px) 1800px, 100vw" width={1800} height={800} />
          <img
            src={photos.team800}
            srcSet={srcSets.team}
            sizes="100vw"
            width={800}
            height={600}
            loading="lazy"
            decoding="async"
            alt="The three LifeLoop founders outside Milton District High School, holding the first-place plaque and the incubator"
            className="block aspect-[3/2] w-full object-cover object-[50%_85%] md:aspect-[9/4]"
          />
        </picture>
      </PhotoBand>
      <Pitch />
      <Proof />
      <Explore />
      <Waitlist />
    </Layout>
  )
}
