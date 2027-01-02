import type { CSSProperties } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import ScrollReveal from "./ScrollReveal.tsx";

const hardwareLinks = [
  {
    title: "Quantum Chip",
    image: "/visuals/hardware-v3/01-quantum-chip",
    alt: "An exposed superconducting circuit in an open gold-colored package.",
    accent: "rgba(168, 85, 247, 0.42)",
  },
  {
    title: "Quantum Processor Module",
    image: "/visuals/hardware-v3/02-quantum-processor-module",
    alt: "A packaged quantum processor with a dark cover and microwave connections on both sides.",
    accent: "rgba(59, 130, 246, 0.34)",
  },
  {
    title: "Dilution Refrigerator",
    image: "/visuals/hardware-v3/03-dilution-refrigerator",
    alt: "A suspended stack of cryogenic cooling stages and microwave lines.",
    accent: "rgba(34, 197, 94, 0.30)",
  },
];

export default function HomeVisualFocus() {
  return (
    <section id="explore-research" className="bg-background text-text-primary scroll-mt-24">
      <div className="mx-auto w-full max-w-[1480px] px-6 py-24 md:px-12 md:py-32">
        <div className="grid gap-6 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] md:items-end">
          <ScrollReveal variant="fade-up" duration={1} delay={0}>
            <h2 className="text-[clamp(3.2rem,6vw,6.5rem)] leading-[0.92] text-text-primary">Quantum Systems</h2>
          </ScrollReveal>
        </div>

        <div className="mt-12 grid gap-8">
          <ScrollReveal variant="blur" duration={1} delay={0.15}>
            <a
              href="/quantum-lab.html"
              className="group grid overflow-hidden rounded-lg border border-border bg-surface transition-colors duration-150 hover:border-border-strong hover:bg-surface-raised lg:grid-cols-[minmax(360px,1fr)_minmax(0,0.86fr)]"
            >
              <img
                src="/visuals/04-ion-trap-1600.webp"
                alt=""
                className="home-visual-card__image h-full min-h-[460px] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
              />
              <div className="home-visual-card__panel flex flex-col justify-center p-8 md:p-10">
                <h3 className="mt-5 text-h2 text-text-primary">Step inside the quantum lab.</h3>
                <p className="mt-5 max-w-md text-body-lg text-text-secondary">
                  Explore the hardware. Diagnose the system. Run the experiment.
                </p>
                <span className="home-cta-link mt-8 w-fit text-small font-medium text-accent transition-colors duration-150 group-hover:text-accent-hover">
                  <span className="home-cta-link__label">Enter the lab</span>
                  <ArrowRight
                    size={15}
                    strokeWidth={1.7}
                    className="home-cta-link__icon transition-transform duration-150"
                  />
                </span>
              </div>
            </a>
          </ScrollReveal>

          <figure>
            <figcaption className="mb-4 text-small text-text-secondary">Concept illustrations of superconducting quantum hardware.</figcaption>
            <div className="grid gap-5 lg:grid-cols-3">
            {hardwareLinks.map((item, index) => (
              <ScrollReveal
                key={item.title}
                variant={index === 0 ? "fade-left" : index === 1 ? "fade-up" : "fade-right"}
                duration={1}
                delay={index === 0 ? 0 : index === 1 ? 0.3 : 0.6}
              >
                <Link
                  to="/projects"
                  style={{ "--card-accent": item.accent } as CSSProperties}
                  className="home-visual-chip group overflow-hidden rounded-lg border border-border bg-surface transition-colors duration-150 hover:border-border-strong hover:bg-surface-raised"
                >
                  <img
                    src={`${item.image}-800.webp`}
                    srcSet={`${item.image}-800.webp 800w, ${item.image}-1600.webp 1600w`}
                    sizes="(min-width: 1480px) 448px, (min-width: 1024px) 33vw, 100vw"
                    width={800}
                    height={400}
                    alt={item.alt}
                    className="home-visual-chip__image h-auto w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                  <div className="home-visual-chip__panel p-6">
                    <h3 className="mt-4 text-h3 text-text-primary">{item.title}</h3>
                    <span className="home-cta-link mt-6 w-fit text-small font-medium text-accent transition-colors duration-150 group-hover:text-accent-hover">
                      <span className="home-cta-link__label">View projects</span>
                      <ArrowRight
                        size={15}
                        strokeWidth={1.7}
                        className="home-cta-link__icon transition-transform duration-150"
                      />
                    </span>
                  </div>
                </Link>
              </ScrollReveal>
            ))}
            </div>
          </figure>
        </div>
      </div>
    </section>
  );
}
