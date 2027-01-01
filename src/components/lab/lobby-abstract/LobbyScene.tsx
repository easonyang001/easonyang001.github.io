import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { labPath, type LabStation } from "../../../data/labPath.ts";
import { labTools } from "../../../data/labTools.ts";
import SceneCanvas from "./SceneCanvas.tsx";

/** The station's first tool, or its research link while it has no tool. */
function destination(station: LabStation) {
  const slug = station.tools[0]?.slug;
  const tool = labTools.find((item) => item.slug === slug);
  if (tool) return { href: `/lab/${tool.slug}`, label: tool.name };
  return station.researchLinks[0] ?? { href: "/lab", label: "Lab" };
}

const stations = labPath.map((station) => ({ station, target: destination(station) }));

// On large screens cards open towards empty space, clear of the other stations.
// Under 1280 x 780 the nodes sit too close together: see the docked card.
const CARD_PLACEMENT = [
  "right-[calc(100%-8px)] top-1/2",
  "bottom-full -left-6",
  "bottom-full -left-[76px]",
  "bottom-full -right-[100px]",
  "bottom-full -right-[110px]",
];

export interface LobbySceneProps {
  paused: boolean;
  /** The scene has drawn. */
  onReady: () => void;
  /** The scene is gone, also when WebGLGate dropped it after a lost context. */
  onGone: () => void;
}

/**
 * The abstract 3D lobby: qubit lattice, energy landscape and Bloch spheres, with
 * the five stations as links that follow their nodes. It pulls in three.js, so
 * only LobbyGate's dynamic import may reference this module.
 */
export default function LobbyScene({ paused, onReady, onGone }: LobbySceneProps) {
  const [active, setActive] = useState<number | null>(null);
  const [drawn, setDrawn] = useState(false);
  const [visible, setVisible] = useState(true);
  const anchors = useRef<(HTMLElement | null)[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const activeStation = active === null ? null : stations[active];

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => onGone, [onGone]);

  const release = (index: number) => setActive((current) => (current === index ? null : current));

  return (
    <div ref={root} className={`absolute inset-0 transition-opacity duration-500 ${drawn ? "opacity-100" : "opacity-0"}`}>
      <SceneCanvas
        active={active}
        paused={paused}
        visible={visible || !drawn}
        anchors={anchors}
        onReady={() => {
          setDrawn(true);
          onReady();
        }}
      />

      <ol aria-label="Learning stations" className={drawn ? "" : "hidden"}>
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
                onPointerLeave={() => release(index)}
                onFocus={() => setActive(index)}
                onBlur={() => release(index)}
                className="group absolute -left-6 -top-6 block h-12 w-12 rounded-full focus:outline-none"
              >
                <span
                  aria-hidden
                  className="absolute inset-1 rounded-full border border-transparent transition-colors duration-150 group-hover:border-accent-hover/70 group-focus-visible:border-2 group-focus-visible:border-accent-hover"
                />
                <span
                  aria-hidden
                  className={`absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap [text-shadow:0_0_6px_#020617,0_0_3px_#020617] font-mono text-[12px] tracking-[0.08em] text-text-primary transition-opacity duration-150 ${
                    isActive ? "[@media(min-width:1280px)_and_(min-height:780px)]:opacity-0" : "opacity-100"
                  }`}
                >
                  <span className="text-accent-hover">{station.number}</span> {station.title}
                </span>
                <span
                  aria-hidden
                  className={`absolute hidden w-[288px] rounded-lg border border-border-strong bg-surface p-6 text-left transition-opacity duration-150 [@media(min-width:1280px)_and_(min-height:780px)]:block ${
                    CARD_PLACEMENT[index]
                  } ${isActive ? "opacity-100" : "pointer-events-none opacity-0"}`}
                >
                  <span className="block font-mono text-[12px] tracking-[0.08em] text-accent-hover">{station.number}</span>
                  <span className="mt-2 block font-display text-[26px] font-medium leading-tight text-text-primary">
                    {station.title}
                  </span>
                  <span className="mt-2 block text-[14px] leading-normal text-text-secondary">{station.question}</span>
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

      {/* Tablets and short windows: one card docked under the lattice, clear of every node. */}
      {activeStation && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-12 bottom-24 z-20 mx-auto flex max-w-[672px] items-center justify-between gap-8 rounded-lg border border-border-strong bg-surface px-6 py-4 [@media(min-width:1280px)_and_(min-height:780px)]:hidden"
        >
          <span>
            <span className="block font-display text-[26px] font-medium leading-tight text-text-primary">
              {activeStation.station.title}
            </span>
            <span className="mt-1 block text-[14px] leading-normal text-text-secondary">
              {activeStation.station.question}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-[14px] text-text-primary">
            {activeStation.target.label}
            <ArrowRight size={14} className="text-accent-hover" />
          </span>
        </div>
      )}
    </div>
  );
}
