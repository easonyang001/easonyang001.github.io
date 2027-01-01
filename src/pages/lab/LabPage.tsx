import LabPathList, { LAB_PATH_LIST_ID } from "../../components/lab/LabPathList.tsx";
import LobbyGate from "../../components/lab/lobby-abstract/LobbyGate.tsx";
import { useSeo } from "../../lib/seo/useSeo.ts";

export default function LabPage() {
  useSeo({
    title: "Quantum Lab",
    description:
      "A hands-on workspace for quantum states, circuits, variational models, optimization, kernels, and immersive lab experiments.",
    path: "/lab",
  });

  return (
    <>
      {/* The 3D scene is an extra; the path list below is the complete way in. */}
      <LobbyGate listId={LAB_PATH_LIST_ID} />
      <div className="section-container">
        <LabPathList />
      </div>
    </>
  );
}
