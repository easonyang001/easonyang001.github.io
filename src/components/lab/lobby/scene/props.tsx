import { useEffect, useMemo } from "react";
import { Html } from "@react-three/drei";
import * as THREE from "three";

export function useCanvasTexture(lines: string[], accent = "#67e8f9") {
  const texture = useMemo(() => {
    if (typeof document === "undefined") {
      const fallback = new THREE.Texture();
      fallback.needsUpdate = true;
      return fallback;
    }
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable");
    }

    ctx.fillStyle = "#ECEDEA";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, "rgba(255,255,255,0.72)");
    grad.addColorStop(1, "rgba(255,255,255,0.34)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = accent;
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

    ctx.fillStyle = "#222829";
    ctx.font = "700 64px Arial";
    ctx.fillText(lines[0] ?? "", 56, 110);

    ctx.font = "400 34px Arial";
    ctx.fillStyle = "#30383B";
    lines.slice(1).forEach((line, index) => {
      ctx.fillText(line, 56, 180 + index * 58);
    });

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, [accent, lines.join("|")]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

export function StationLabel({
  text,
  active,
}: {
  text: string;
  active?: boolean;
}) {
  return (
    <Html center>
      <div
        className={`rounded-full border px-3 py-1 text-[11px] uppercase tracking-[0.28em] backdrop-blur-sm ${
          active ? "border-[#38C6A3]/70 bg-[#ECEDEA]/95 text-[#222829]" : "border-[#B9BEC0]/60 bg-[#ECEDEA]/85 text-[#30383B]/80"
        }`}
      >
        {text}
      </div>
    </Html>
  );
}

export function RailLight({ position, width = 1.5 }: { position: [number, number, number]; width?: number }) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[width, 0.1, 0.18]} />
        <meshStandardMaterial color="#ECEDEA" emissive="#3A8DDE" emissiveIntensity={0.22} />
      </mesh>
    </group>
  );
}
