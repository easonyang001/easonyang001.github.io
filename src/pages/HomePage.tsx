import { lazy, Suspense } from "react";
import { MotionConfig } from "framer-motion";
import Hero from "../components/Hero.tsx";
import HomeAbout from "../components/home/HomeAbout.tsx";
import HomeCursorGlow from "../components/home/HomeCursorGlow.tsx";
import HomeVisualFocus from "../components/home/HomeVisualFocus.tsx";
import HomeExploreLinks from "../components/home/HomeExploreLinks.tsx";
import { useSeo } from "../lib/seo/useSeo.ts";

// Lazy so the full news data does not delay the hero.
const HomeWeeklyQuestion = lazy(() => import("../components/home/HomeWeeklyQuestion.tsx"));

export default function HomePage() {
  useSeo({
    description:
      "Mrama Institute for Quantum Information and Intelligence is an independent research institute advancing quantum computing, quantum information science, artificial intelligence, and intelligent optimization.",
    path: "/",
  });

  return (
    <MotionConfig reducedMotion="user">
      <HomeCursorGlow />
      <Hero />
      <Suspense fallback={null}>
        <HomeWeeklyQuestion />
      </Suspense>
      <HomeAbout />
      <HomeVisualFocus />
      <HomeExploreLinks />
    </MotionConfig>
  );
}
