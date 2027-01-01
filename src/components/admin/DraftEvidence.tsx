import type { ReactNode } from "react";
import type { NewsDraftSource, PaperIntelligence, PaperIntelligenceEvidence } from "../../lib/admin/newsDrafts.ts";
import { FOCUS_RING } from "./ui/fieldContext.ts";

const STRENGTH: Record<PaperIntelligenceEvidence["strength"], { label: string; className: string }> = {
  strong: { label: "強", className: "text-text-secondary" },
  moderate: { label: "中等", className: "text-text-secondary" },
  weak: { label: "薄弱", className: "text-warning" },
  unsupported: { label: "無依據", className: "text-warning" },
};

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details open className="border-t border-border">
      <summary className={`min-h-11 cursor-pointer rounded-md py-3 text-text-secondary ${FOCUS_RING}`}>
        <h2 className="ml-1 inline text-h4 text-text-primary">{title}</h2>
      </summary>
      <div className="break-words pb-6 text-small text-text-secondary">{children}</div>
    </details>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-medium text-text-primary">{label}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}

function FactList({ label, items }: { label: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <Fact label={label}>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </Fact>
  );
}

const listed = (items: string[]) => items.join("、") || "未提及";

/**
 * The Paper Intelligence and Evidence Matrix that scripts/research/paper_analyzer.py
 * computed for the week's deep dive: the facts the generated text was grounded
 * in, so the reviewer does not have to trust the prose blind.
 */
export function EvidencePanel({ paper }: { paper: PaperIntelligence | null }) {
  return (
    <Panel title="證據">
      {paper ? (
        <dl className="space-y-4">
          <Fact label="研究問題">{paper.research_question}</Fact>
          <Fact label="動機">{paper.motivation}</Fact>
          <Fact label="核心貢獻">{paper.core_contribution}</Fact>
          <Fact label="方法">
            <p>{paper.method.core_idea}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>量子部分：{paper.method.quantum_component}</li>
              <li>古典部分：{paper.method.classical_component}</li>
            </ul>
          </Fact>
          <Fact label="實驗">
            <ul className="list-disc space-y-1 pl-5">
              <li>資料集：{listed(paper.experiments.datasets)}</li>
              <li>比較基準：{listed(paper.experiments.baselines)}</li>
              <li>評估指標：{listed(paper.experiments.metrics)}</li>
              <li>硬體或模擬器：{paper.experiments.hardware_or_simulator}</li>
            </ul>
          </Fact>
          <FactList label="主要結果" items={paper.key_results} />
          <FactList label="限制" items={paper.limitations} />
          <FactList label="論文中證據不足的主張" items={paper.unsupported_or_weak_claims} />
          {paper.evidence.length > 0 && (
            <Fact label="主張與證據">
              <ul className="space-y-3">
                {paper.evidence.map((item, index) => (
                  <li key={index}>
                    <p className="text-text-primary">{item.claim}</p>
                    <p>
                      {item.evidence}
                      <span className={STRENGTH[item.strength].className}>（{STRENGTH[item.strength].label}）</span>
                    </p>
                  </li>
                ))}
              </ul>
            </Fact>
          )}
        </dl>
      ) : (
        <p>本週沒有論文全文分析，內容只根據摘要產生。</p>
      )}
    </Panel>
  );
}

export function SourcesPanel({ sources }: { sources: NewsDraftSource[] }) {
  return (
    <Panel title={`來源（${sources.length}）`}>
      {sources.length > 0 ? (
        <ul>
          {sources.map((source) => (
            <li key={source.id}>
              <a
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className={`flex min-h-11 flex-col justify-center rounded-md py-2 text-accent-hover transition-colors duration-150 hover:text-text-primary ${FOCUS_RING}`}
              >
                <span className="text-text-secondary">{source.type === "arxiv" ? "arXiv" : "新聞"}</span>
                {source.title}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>這份草稿沒有列出來源。</p>
      )}
    </Panel>
  );
}
