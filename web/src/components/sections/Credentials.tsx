const items = [
  { label: "1st place", text: "Ontario AgRobotics provincial finals" },
  { label: "Top 6 in Ontario", text: "Western Fair District Agricultural Showcase" },
  { label: "Patent pending", text: "Provisional patent filed" },
  { label: "Community partner", text: "Open Spaces Farms, Ontario" },
]

export function Credentials() {
  return (
    <section aria-label="Recognition" className="border-b">
      <dl className="container-page grid grid-cols-2 lg:grid-cols-4">
        {items.map((item, i) => (
          <div
            key={item.label}
            className={[
              "py-7 pr-4",
              i % 2 === 1 ? "border-l pl-5" : "",
              i >= 2 ? "border-t lg:border-t-0" : "",
              i === 2 ? "lg:border-l lg:pl-5" : "",
            ].join(" ")}
          >
            <dt className="eyebrow min-h-[2lh] text-primary sm:min-h-0">{item.label}</dt>
            <dd className="mt-2 text-[0.95rem] font-medium text-foreground">{item.text}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
