import { Link } from "react-router-dom";
import { news } from "../../data/news.ts";
import { getWeeklyQuestion } from "../../lib/news/weeklyQuestion.ts";
import ScrollReveal from "./ScrollReveal.tsx";

const question = getWeeklyQuestion(news);

const langOf = (text: string) => (/\p{Script=Han}/u.test(text) ? "zh-TW" : undefined);

export default function HomeWeeklyQuestion() {
  if (!question) return null;

  return (
    <section className="bg-background text-text-primary">
      <div className="mx-auto w-full max-w-content px-6 py-20 md:px-12 md:py-32">
        <ScrollReveal className="max-w-prose">
          <h2 lang={langOf(question.headline)} className="text-h2 text-text-primary">
            {question.headline}
          </h2>
          {question.line && (
            <p lang={langOf(question.line)} className="mt-6 text-body-lg text-text-secondary">
              {question.line}
            </p>
          )}
          <Link
            to={question.href}
            className="home-cta-link mt-8 text-small font-medium text-accent transition-colors duration-150 hover:text-accent-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            <span className="home-cta-link__label">Explore the evidence</span>
            <span aria-hidden="true" className="home-cta-link__icon">
              &rarr;
            </span>
          </Link>
        </ScrollReveal>
      </div>
    </section>
  );
}
