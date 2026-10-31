import { Layout } from "@/components/Layout"
import { Hero } from "@/components/sections/Hero"
import { Credentials } from "@/components/sections/Credentials"
import { Pitch } from "@/components/sections/Pitch"
import { Proof } from "@/components/sections/Proof"
import { Explore } from "@/components/sections/Explore"
import { Waitlist } from "@/components/sections/Waitlist"

/** Home: the hero's scroll story, then the pitch video and the photos, then where to go next. */
export function HomePage() {
  return (
    <Layout page="/">
      <Hero />
      <Credentials />
      <Pitch />
      <Proof />
      <Explore />
      <Waitlist />
    </Layout>
  )
}
