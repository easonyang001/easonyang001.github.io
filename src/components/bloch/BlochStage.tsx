import { lazy } from "react";
import LabStage from "../lab/stage/LabStage.tsx";
import WebGLGate from "../lab/stage/WebGLGate.tsx";
import BlochProjection from "./BlochProjection.tsx";
import { turnMotion, turnLabel, turnStaysPut, type BlochViewProps } from "./blochModel.ts";

const BlochCanvas = lazy(() => import("./BlochCanvas.tsx"));

interface BlochStageProps extends BlochViewProps {
  description: string;
}

/** The sphere, with a caption naming the rotation that was just applied. */
export default function BlochStage({ description, ...view }: BlochStageProps) {
  const last = view.turns[view.turns.length - 1];
  return (
    <LabStage label="Bloch sphere" description={description} clock={view.clock} className="h-full">
      <WebGLGate allowReducedMotion fallback={<BlochProjection {...view} />}>
        <BlochCanvas {...view} />
      </WebGLGate>
      {last && (
        <div aria-hidden="true" className="pointer-events-none absolute left-4 top-4 z-10 max-w-[38%] md:left-6 md:top-6">
          <p className="readout text-small text-text-primary">{turnLabel(last)}</p>
          <p className="text-small text-text-secondary">{turnMotion(last)}</p>
          {turnStaysPut(last) && <p className="text-small text-text-secondary">State is on this axis, so it stays put.</p>}
        </div>
      )}
    </LabStage>
  );
}
