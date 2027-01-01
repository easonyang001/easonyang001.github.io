import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight } from "lucide-react";
import AboutGlance from "./AboutGlance.tsx";
import AboutCircuitBackground from "./AboutCircuitBackground.tsx";

export default function AboutHero() {
  const reduceMotion = useReducedMotion();

  return (
    <section className="section-container section-container--page relative overflow-hidden border-t border-border scroll-mt-24">
      <AboutCircuitBackground />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-transparent via-background/40 to-background" />

      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        className="relative"
      >
        <h1 className="text-h2 md:text-h2-lg text-text-primary">About the Institute</h1>

        <p className="mt-4 max-w-prose text-body-lg text-text-secondary">
          Mrama Institute studies quantum information, machine learning, and optimization across
          quantum and classical computers.
        </p>
        <AboutGlance />
        <nav aria-label="Explore the institute" className="mb-8 flex flex-wrap gap-x-6 gap-y-1">
          {[
            ["Research areas", "#principles"],
            ["Team", "#founding-team"],
            ["Collaboration", "#collaboration"],
          ].map(([label, href]) => (
            <a
              key={href}
              href={href}
              className="inline-flex min-h-11 items-center gap-1.5 text-small font-medium text-accent hover:underline"
            >
              {label}
              <ArrowDown size={14} aria-hidden="true" />
            </a>
          ))}
          <Link
            to="/publications"
            className="inline-flex min-h-11 items-center gap-1.5 text-small font-medium text-accent hover:underline"
          >
            Publications
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </nav>

        <section id="story" className="max-w-prose scroll-mt-40">
          <h2 className="section-kicker">Our Story</h2>
          <div className="mt-4 space-y-4 text-body-lg text-text-secondary">
            <p>
              Mrama began with Chia-Chen in Taiwan and Alexandre in France, two young researchers
              who found in each other the same passion for understanding difficult problems and
              building ideas that could move beyond the page.
            </p>
            <img
              src="/visuals/02-cities-768.webp"
              srcSet="/visuals/02-cities-768.webp 768w, /visuals/02-cities-1600.webp 1600w"
              sizes="(max-width: 768px) 100vw, 65ch"
              width={1600}
              height={900}
              alt="A light trail joins the Paris and Taipei skylines in an imagined landscape."
              className="block h-auto w-full"
            />
          </div>
          <details className="group mt-4 border-b border-border pb-4">
            <summary className="w-fit cursor-pointer py-2 text-small font-medium text-accent">
              <span className="group-open:hidden">Read the full story</span>
              <span className="hidden group-open:inline">Show less</span>
            </summary>
            <div className="mt-4 space-y-4 text-body-lg text-text-secondary">
              <p>
                Across different cultures, languages, and time zones, their conversations kept
                returning to the same questions: how quantum information could reshape computation,
                how intelligent systems could help solve real-world problems, and how research could
                remain open, curious, and useful.
              </p>
              <p>
                That shared curiosity became a commitment. Together, they founded Mrama as the kind
                of research institute they wanted to see in the world: independent in thought,
                international in spirit, and driven by the belief that ambitious science can begin
                with a small team and genuine passion.
              </p>
              <p>
                Inside that story is the image of one dragon: a single continuous path linking
                imagination, research, software, education, and public knowledge. For Mrama, the
                dragon is not decoration. It is a promise that ideas should travel all the way from a
                first question to a working, shareable system.
              </p>
              <div>
                <h3 className="section-kicker">Organization</h3>
                <p className="mt-4 text-body-lg text-text-secondary">
                  Mrama Institute is an independent, self-funded research project co-founded across
                  Taiwan and France. It is not yet a registered legal entity. Its work focuses on
                  practical research in quantum information, quantum optimization, quantum machine
                  learning, intelligent systems, and one-dragon workflows that connect research,
                  engineering, education, and open-source publication.
                </p>
              </div>
            </div>
          </details>
        </section>
      </motion.div>
    </section>
  );
}
