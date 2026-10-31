/**
 * Print / Save as PDF: open every FAQ answer and load lazy images before the page is
 * laid out for paper, then close the answers that were closed. Styles live in the
 * `@media print` block in index.css.
 */
export function preparePrint() {
  let opened: HTMLDetailsElement[] = []
  const before = () => {
    opened = Array.from(document.querySelectorAll<HTMLDetailsElement>("details:not([open])"))
    opened.forEach((d) => (d.open = true))
    document.querySelectorAll<HTMLImageElement>('img[loading="lazy"]').forEach((img) => (img.loading = "eager"))
  }
  const after = () => opened.forEach((d) => (d.open = false))
  window.addEventListener("beforeprint", before)
  window.addEventListener("afterprint", after)
  return () => {
    window.removeEventListener("beforeprint", before)
    window.removeEventListener("afterprint", after)
  }
}
