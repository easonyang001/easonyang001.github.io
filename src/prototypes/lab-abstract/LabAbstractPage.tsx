import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { labPath, type LabStation } from "../../data/labPath.ts";
import { labTools } from "../../data/labTools.ts";
import { useSeo } from "../../lib/seo/useSeo.ts";
import Scene from "./Scene.tsx";

/** The station's first tool, or its research link while it has no tool. */
function destination(station: LabStation) {
  const slug = station.tools[0]?.slug;
  const tool = labTools.find((item) => item.slug === slug);
  if (tool) return { href: `/lab/${tool.slug}`, label: tool.name };
  return station.researchLinks[0] ?? { href: "/lab", label: "Lab" };
}

const stations = labPath.map((station) => ({ station, target: destination(station) }));

// Cards open towards empty space so they keep the other stations clear on desktop.
const CARD_PLACEMENT = [
  "left-[calc(100%-8px)] top-1/2",
  "bottom-full -left-6",
  "bottom-full -left-[60px]",
  "bottom-full -right-[100px]",
  "bottom-full -right-[80px]",
];

function hasWebGL() {
  return Boolean(document.createElement("canvas").getContext("webgl2"));
}

/** Prototype B for the /lab lobby: abstract scientific visualization. */
export default function LabAbstractPage() {
  useSeo({ title: "Lab prototype: abstract", path: "/lab/prototype/abstract", robots: "noindex, nofollow" });
  const reduced = useReducedMotion() ?? false;
  const [webgl] = useState(hasWebGL);
  const [active, setActive] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(true);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const section = useRef<HTMLElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(section.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <section ref={section} className="relative h-[100svh] min-h-[640px] overflow-hidden">
        {webgl && (
          <div className={`absolute inset-0 transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}>
            <Scene
              active={active}
              still={reduced || paused}
              reduced={reduced}
              visible={visible}
              anchors={anchors}
              onReady={() => setReady(true)}
            />
          </div>
        )}

        <div className="pointer-events-none relative mx-auto max-w-content px-6 pt-36 md:px-12 md:pt-44">
          <h1 className="text-h2 text-text-primary md:text-h2-lg">Quantum Lab</h1>
          <p className="mt-4 max-w-[320px] text-body-lg text-text-secondary">
            Five stations, from the state of one qubit to a research problem.
          </p>
        </div>

        {webgl && (
          <ol aria-label="Learning stations" className={ready ? "hidden md:block" : "hidden"}>
            {stations.map(({ station, target }, index) => {
              const isActive = active === index;
              return (
                <li
                  key={station.id}
                  ref={(element) => {
                    anchors.current[index] = element;
                  }}
                  className={`absolute left-0 top-0 ${isActive ? "z-20" : "z-10"}`}
                >
                  <Link
                    to={target.href}
                    aria-label={`${station.number} ${station.title}. ${station.question} Opens ${target.label}.`}
                    onPointerEnter={() => setActive(index)}
                    onPointerLeave={() => setActive((current) => (current === index ? null : current))}
                    onFocus={() => setActive(index)}
                    onBlur={() => setActive((current) => (current === index ? null : current))}
                    className="group absolute -left-6 -top-6 block h-12 w-12 rounded-full focus:outline-none"
                  >
                    <span
                      aria-hidden
                      className="absolute inset-1 rounded-full border border-transparent transition-colors duration-150 group-hover:border-accent-hover/70 group-focus-visible:border-2 group-focus-visible:border-accent-hover"
                    />
                    <span
                      aria-hidden
                      className={`absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap [text-shadow:0_0_6px_#020617,0_0_3px_#020617] font-mono text-[12px] tracking-[0.08em] text-text-primary transition-opacity duration-150 ${
                        isActive ? "opacity-0" : "opacity-100"
                      }`}
                    >
                      <span className="text-accent-hover">{station.number}</span> {station.title}
                    </span>
                    <span
                      aria-hidden
                      className={`absolute w-[288px] rounded-lg border border-border-strong bg-surface p-6 text-left transition-opacity duration-150 ${
                        CARD_PLACEMENT[index]
                      } ${isActive ? "opacity-100" : "pointer-events-none opacity-0"}`}
                    >
                      <span className="block font-mono text-[12px] tracking-[0.08em] text-accent-hover">
                        {station.number}
                      </span>
                      <span className="mt-2 block font-display text-[26px] font-medium leading-tight text-text-primary">
                        {station.title}
                      </span>
                      <span className="mt-2 block text-[14px] leading-normal text-text-secondary">
                        {station.question}
                      </span>
                      <span className="mt-4 flex items-center gap-2 border-t border-border pt-4 text-[14px] text-text-primary">
                        {target.label}
                        <ArrowRight size={14} className="text-accent-hover" />
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto flex max-w-content items-end justify-between gap-6 px-6 pb-8 text-small text-text-secondary md:px-12">
          <p>Concept illustration: a coupling graph settling over an energy landscape.</p>
          {webgl && !reduced && (
            <button
              type="button"
              onClick={() => setPaused((value) => !value)}
              className="pointer-events-auto shrink-0 rounded-md px-2 py-1 transition-colors duration-150 hover:text-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            >
              {paused ? "Resume motion" : "Pause motion"}
            </button>
          )}
        </div>
      </section>

      {/* Small screens and browsers without WebGL get the stations as a list. */}
      <ol className={`section-container divide-y divide-border !py-12 ${webgl ? "md:hidden" : ""}`}>
        {stations.map(({ station, target }) => (
          <li key={station.id}>
            <Link to={target.href} className="block py-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
              <span className="font-mono text-[12px] tracking-[0.08em] text-accent-hover">{station.number}</span>
              <span className="mt-1 block text-h3 text-text-primary">{station.title}</span>
              <span className="mt-1 block text-small text-text-secondary">{station.question}</span>
            </Link>
          </li>
        ))}
      </ol>
    </>
  );
}
