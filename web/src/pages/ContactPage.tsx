import { Layout } from "@/components/Layout"
import { ContactOpener } from "@/components/openers/ContactOpener"
import { Connect } from "@/components/sections/Connect"

/** Get involved: the founders' faces and the two actions, then the asks and the form. */
export function ContactPage() {
  return (
    <Layout page="/contact">
      <ContactOpener />
      <Connect />
    </Layout>
  )
}
