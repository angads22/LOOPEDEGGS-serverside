import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { ArrowUpRight, LoaderCircle } from "lucide-react"

import { buttonClasses } from "@/components/Button"
import { Reveal } from "@/components/Reveal"
import { SectionHeader } from "@/components/SectionHeader"
import { INSTAGRAM_URL } from "@/lib/photos"
import { cn } from "@/lib/utils"

const seeking = [
  { title: "Funding", text: "Seed funding for LifeLoop V3 development and manufacturing." },
  { title: "Strategic guidance", text: "Advisors with experience in agriculture, hardware or deep-tech startups." },
  { title: "Industry connections", text: "Introductions to farmers, co-ops and distributors in small-scale agriculture." },
]

type FieldName = "name" | "email" | "message"
type Status = { kind: "idle" | "sending" | "success" | "error"; message?: string }

/** The server's error codes, in words a visitor can act on. */
function serverMessage(code: string) {
  if (code === "payload_too_large") return "That message is too long. Please shorten it and try again."
  if (code === "Invalid email address") return "That email doesn't look quite right."
  if (code === "server_error" || !code) return "Something went wrong on our end. Please try again shortly."
  return "We couldn't send that. Please check the form and try again."
}

const inputClass =
  "w-full rounded-[10px] border bg-background px-4 py-3 text-base text-foreground placeholder:text-muted-foreground transition-[border-color,box-shadow] duration-200 outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 aria-[invalid=true]:border-danger"

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-foreground">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </div>
  )
}

function ContactForm() {
  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({})
  const formRef = useRef<HTMLFormElement>(null)
  // set synchronously, so a fast double-click can't send twice before React re-renders
  const inFlight = useRef(false)
  // Without JavaScript the browser posts the form itself (method/action below) and the server
  // answers with a page; the browser's own validation does the checking until the script is up
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form).entries()) as Record<string, string>

    const next: Partial<Record<FieldName, string>> = {}
    if (!data.name?.trim()) next.name = "Please tell us your name."
    if (!data.email?.trim()) next.email = "Please add your email so we can reply."
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) next.email = "That email doesn't look quite right."
    if (!data.message?.trim()) next.message = "Please write a short message."
    setErrors(next)
    const firstInvalid = (["name", "email", "message"] as FieldName[]).find((f) => next[f])
    if (firstInvalid) {
      // an earlier "Message sent!" or server error no longer applies
      setStatus({ kind: "idle" })
      form.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus()
      return
    }

    if (inFlight.current) return
    inFlight.current = true
    setStatus({ kind: "sending" })
    // Don't spin forever if the server or the connection stalls
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 15000)
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal: controller.signal,
      })
      if (res.ok) {
        setStatus({ kind: "success", message: "Message sent! We'll be in touch soon." })
        formRef.current?.reset()
        return
      }
      if (res.status === 429) {
        throw new Error("You've sent a few messages already. Please try again in about an hour.")
      }
      const body = await res.json().catch(() => ({}))
      throw new Error(serverMessage(typeof body.error === "string" ? body.error : ""))
    } catch (err) {
      const message =
        err instanceof DOMException && err.name === "AbortError"
          ? "The server took too long to answer. Please try again in a moment."
          : err instanceof TypeError
            ? "We couldn't reach the server. Check your connection and try again."
            : err instanceof Error && err.message
              ? err.message
              : "Something went wrong. Please try again shortly."
      setStatus({ kind: "error", message })
    } finally {
      window.clearTimeout(timer)
      inFlight.current = false
    }
  }

  const describedBy = (f: FieldName) => (errors[f] ? `cf-${f}-error` : undefined)
  const sending = status.kind === "sending"

  return (
    <form ref={formRef} onSubmit={onSubmit} noValidate={mounted} method="post" action="/api/contact" className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="cf-name" label="Name" error={errors.name}>
          <input id="cf-name" name="name" type="text" required autoComplete="name" maxLength={120} placeholder="Your name" className={inputClass} aria-invalid={!!errors.name} aria-describedby={describedBy("name")} />
        </Field>
        <Field id="cf-email" label="Email" error={errors.email}>
          <input id="cf-email" name="email" type="email" required autoComplete="email" maxLength={120} placeholder="you@example.com" className={inputClass} aria-invalid={!!errors.email} aria-describedby={describedBy("email")} />
        </Field>
      </div>
      <Field id="cf-subject" label="I'm interested in…">
        <select id="cf-subject" name="subject" defaultValue="funding" className={inputClass}>
          <option value="funding">Funding / investment</option>
          <option value="guidance">Strategic guidance</option>
          <option value="connections">Industry connections</option>
          <option value="partnership">Partnership</option>
          <option value="other">Other</option>
        </select>
      </Field>
      <Field id="cf-message" label="Message" error={errors.message}>
        <textarea id="cf-message" name="message" rows={5} required maxLength={2000} placeholder="Tell us about yourself and how you'd like to work with us…" className={cn(inputClass, "resize-y")} aria-invalid={!!errors.message} aria-describedby={describedBy("message")} />
      </Field>
      <p className="text-sm text-muted-foreground">
        We'll only use your details to reply. See our{" "}
        <a href="/privacy" className="text-primary underline underline-offset-2">
          Privacy Policy
        </a>
        .
      </p>
      <button type="submit" disabled={sending} className={buttonClasses("primary", "w-full disabled:cursor-wait disabled:opacity-80")}>
        {sending && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {sending ? "Sending…" : "Send message"}
      </button>
      <p
        role="status"
        aria-live="polite"
        className={cn(
          "min-h-6 text-center text-sm font-semibold",
          status.kind === "success" && "text-primary",
          status.kind === "error" && "text-danger"
        )}
      >
        {status.kind === "success" || status.kind === "error" ? status.message : ""}
      </p>
    </form>
  )
}

export function Connect() {
  return (
    <section id="invest" className="border-t py-16 sm:py-24 lg:py-32">
      <div className="container-page">
        <SectionHeader index="01" label="Get involved" title="Help bring LifeLoop V3 to market">
          V3 is in active development. Three things would move it fastest.
        </SectionHeader>

        {/* the three asks, as a ruled list */}
        <Reveal>
          <dl className="mt-10 border-t sm:mt-14">
            {seeking.map((s, i) => (
              <div key={s.title} className="grid grid-cols-[2.25rem_1fr] gap-y-1 border-b py-5 md:grid-cols-[3rem_16rem_1fr] md:items-baseline md:gap-x-6 md:py-6">
                <span aria-hidden="true" className="pt-1 font-mono text-sm text-primary md:pt-0">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <dt className="text-xl font-semibold tracking-tight">{s.title}</dt>
                <dd className="col-start-2 text-muted-foreground md:col-start-3">{s.text}</dd>
              </div>
            ))}
          </dl>
        </Reveal>

        <div className="mt-12 grid gap-10 sm:mt-16 lg:grid-cols-12 lg:gap-12">
          <Reveal className="lg:col-span-7">
            <div id="contact" className="scroll-mt-24">
              <h3 className="text-3xl tracking-tight">Get in touch</h3>
              <p className="mt-2 mb-8 text-muted-foreground">Interested in investing, partnering, or just learning more? Send us a message.</p>
              <div className="print:hidden">
                <ContactForm />
              </div>
              <p className="hidden print:block">Send us a message at loopedeggs.ca/contact</p>
            </div>
          </Reveal>
          <Reveal className="lg:col-span-5">
            <aside className="rounded-2xl border bg-surface p-8">
              <p className="eyebrow text-muted-foreground">Follow along</p>
              <h3 className="mt-4 text-2xl tracking-tight">Behind the build</h3>
              <p className="mt-3 text-muted-foreground">
                Updates on LifeLoop V3 development, farm testing, and launch news.
              </p>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener"
                className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-[10px] border border-foreground/15 px-5 py-2.5 font-semibold transition-colors duration-200 hover:bg-background"
              >
                Instagram · @lifeloop_tech
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </aside>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
