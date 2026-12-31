import LabPathList, { LAB_PATH_LIST_ID } from "../../components/lab/LabPathList.tsx";
import LobbyGate from "../../components/lab/lobby/LobbyGate.tsx";
import PageShell from "../../components/PageShell.tsx";

export default function LabPage() {
  return (
    <PageShell
      title="Lab directory"
      description="A hands-on workspace for quantum states, circuits, variational models, optimization, kernels, and immersive lab experiments."
      path="/lab"
    >
      {/* The 3D lab is an extra; the path list below is the complete way in. */}
      <LobbyGate listId={LAB_PATH_LIST_ID} />
      <div className="mt-16">
        <LabPathList />
      </div>
    </PageShell>
  );
}
