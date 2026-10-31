import { Layout } from "@/components/Layout"
import { StoryOpener } from "@/components/openers/StoryOpener"
import { Story } from "@/components/sections/Story"
import { Team } from "@/components/sections/Team"
import { Waitlist } from "@/components/sections/Waitlist"

/** Our story: a photo mosaic beside the headline, then the timeline and the team. */
export function StoryPage() {
  return (
    <Layout page="/story">
      <StoryOpener />
      <Story />
      <Team />
      <Waitlist />
    </Layout>
  )
}
