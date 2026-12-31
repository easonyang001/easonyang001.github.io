import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import LabPathList from "../../components/lab/LabPathList.tsx";
import PageShell from "../../components/PageShell.tsx";
import { LAB_LOBBY_SLUG } from "../../data/labPath.ts";
import { labTools } from "../../data/labTools.ts";

const lobby = labTools.find((tool) => tool.slug === LAB_LOBBY_SLUG);

export default function LabPage() {
  return (
    <PageShell
      title="Lab directory"
      description="A hands-on workspace for quantum states, circuits, variational models, optimization, kernels, and immersive lab experiments."
      path="/lab"
    >
      {/* Lobby slot: L27 replaces this link with LobbyGate. The path list below stays. */}
      {lobby && (
        <div className="mb-12">
          <Link
            to={`/lab/${lobby.slug}`}
            className="inline-flex min-h-11 items-center gap-2 font-medium text-text-primary transition-colors duration-150 hover:text-accent-hover"
          >
            {lobby.name}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      )}

      <LabPathList />
    </PageShell>
  );
}
