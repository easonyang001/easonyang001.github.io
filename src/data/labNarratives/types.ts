export interface NarrativeHook {
  analogy: string;
  question: string;
  invitation: string;
}

export interface Insight {
  id: string;
  condition: (ctx: Record<string, unknown>) => boolean;
  priority?: number;
  tag: "discovery" | "warning" | "tip" | "milestone";
  headline: string;
  body: string;
}

export interface MissionStep {
  id: string;
  title: string;
  instruction: string;
  question?: string;
  prediction?: {
    prompt: string;
    options: { id: string; label: string }[];
  };
  focusControl?: string;
  focusVisual?: string;
  completion: (ctx: Record<string, unknown>) => boolean;
  successMessage: string;
  explanation: string;
  hint?: string;
}

export interface MissionConfig {
  title: string;
  estimatedMinutes: number;
  difficulty: string;
  steps: MissionStep[];
  conclusion: {
    takeaway: string;
    evidence: (ctx: Record<string, unknown>) => string;
    equation?: string;
    nextLab?: string;
    nextLabHref?: string;
  };
}

export interface NarrativeConfig {
  labSlug?: string;
  hook: NarrativeHook;
  insights: Insight[];
  observe?: (ctx: Record<string, unknown>) => string | null;
  mission?: MissionConfig;
  modelScope?: string;
  definitions?: { term: string; meaning: string }[];
  researchNotes?: string[];
  screenReaderSummary?: (ctx: Record<string, unknown>) => string;
}
