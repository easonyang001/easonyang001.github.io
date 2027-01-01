import { Link } from "react-router-dom";
import { news } from "../../data/news.ts";
import { getWeeklyQuestion } from "../../lib/news/weeklyQuestion.ts";
import ScrollReveal from "./ScrollReveal.tsx";

const question = getWeeklyQuestion(news);

const langOf = (text: string) => (/\p{Script=Han}/u.test(text) ? "zh-TW" : undefined);

// Decorative: one ellipse turned and shifted in small steps, with sites on an arc.
// Cyan and slate come from HeroQuantumNetwork.
const TURNS = Array.from({ length: 28 }, (_, i) => i / 27);
const SITES = [-75, -45, -15, 15, 45, 75].map((degrees) => {
  const angle = (degrees * Math.PI) / 180;
  return { x: 119 * Math.cos(angle), y: 112 * Math.sin(angle) };
});

function RingLines() {
  return (
    <svg
      aria-hidden="true"
      viewBox="-122 -118 244 236"
      fill="none"
      className="pointer-events-none absolute -inset-y-8 right-0 hidden h-[calc(100%+4rem)] w-full lg:block"
    >
      {TURNS.map((turn) => (
        <ellipse
          key={turn}
          rx={105}
          ry={72}
          transform={`translate(${36 * turn - 18} ${10 - 20 * turn}) rotate(${110 * turn - 20})`}
          stroke="rgba(148, 190, 230, 0.26)"
          strokeWidth={0.7}
        />
      ))}
      {SITES.map(({ x, y }) => (
        <circle key={y} cx={x} cy={y} r={2.2} fill="rgba(103, 232, 249, 0.55)" />
      ))}
    </svg>
  );
}

export default function HomeWeeklyQuestion() {
  if (!question) return null;

  return (
    <section className="bg-background text-text-primary">
      <div className="mx-auto w-full max-w-[1480px] px-6 py-12 md:px-12 lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-12">
        <ScrollReveal className="max-w-prose">
          <h2 lang={langOf(question.headline)} className="text-h2 text-text-primary">
            {question.headline}
          </h2>
          {question.line && (
            <p lang={langOf(question.line)} className="mt-4 text-body-lg text-text-secondary">
              {question.line}
            </p>
          )}
          <Link
            to={question.href}
            className="home-cta-link mt-4 text-small font-medium text-accent transition-colors duration-150 hover:text-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <span className="home-cta-link__label">Explore the evidence</span>
            <span aria-hidden="true" className="home-cta-link__icon">
              &rarr;
            </span>
          </Link>
        </ScrollReveal>
        <div className="relative">
          <RingLines />
        </div>
      </div>
    </section>
  );
}
