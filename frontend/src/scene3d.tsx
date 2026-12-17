import { useRef, useState, type CSSProperties, type ReactNode } from "react";

// Minimal CSS 3D primitives. No WebGL, no dependency: a box is six faces inside
// a preserve-3d parent, and the camera is one rotateX/rotateZ on the scene.
// The drawing is schematic, so every fact lives in the parts list, not in the
// geometry.

export type Vec3 = { x: number; y: number; z: number };

export function Box({
  at, size, color, raised, className = "", style, children, ...rest
}: {
  at: Vec3;
  size: { w: number; h: number; d: number };
  color: string;
  /** Slightly lighten the top face, for parts that sit on a surface. */
  raised?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
} & React.HTMLAttributes<HTMLDivElement>) {
  const { w, h, d } = size;
  const faces: { cls: string; w: number; h: number; t: string }[] = [
    { cls: "front", w, h, t: `translate(-50%, -50%) translateZ(${d / 2}px)` },
    { cls: "back", w, h, t: `translate(-50%, -50%) rotateY(180deg) translateZ(${d / 2}px)` },
    { cls: "right", w: d, h, t: `translate(-50%, -50%) rotateY(90deg) translateZ(${w / 2}px)` },
    { cls: "left", w: d, h, t: `translate(-50%, -50%) rotateY(-90deg) translateZ(${w / 2}px)` },
    { cls: "top", w, h: d, t: `translate(-50%, -50%) rotateX(90deg) translateZ(${h / 2}px)` },
    { cls: "bottom", w, h: d, t: `translate(-50%, -50%) rotateX(-90deg) translateZ(${h / 2}px)` },
  ];
  return (
    <div {...rest}
         className={`box ${className}`}
         style={{ transform: `translate3d(${at.x}px, ${at.y}px, ${at.z}px)`, ...style }}>
      {faces.map((f) => (
        <div key={f.cls}
             className={`face ${f.cls}`}
             style={{
               width: f.w, height: f.h, background: color,
               transform: f.t,
               filter: raised && f.cls === "top" ? "brightness(1.5)" : undefined,
             }} />
      ))}
      {children}
    </div>
  );
}

/** Orbitable camera. Drag or use the arrow keys; no auto-rotation. */
export function Scene({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [rx, setRx] = useState(58);
  const [rz, setRz] = useState(-38);
  const drag = useRef<{ x: number; y: number; rx: number; rz: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, rx, rz };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    setRz(drag.current.rz + dx * 0.35);
    setRx(Math.min(88, Math.max(8, drag.current.rx - dy * 0.3)));
  };
  const onPointerUp = () => { drag.current = null; };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = 6;
    if (e.key === "ArrowLeft") { setRz(rz - step); e.preventDefault(); }
    if (e.key === "ArrowRight") { setRz(rz + step); e.preventDefault(); }
    if (e.key === "ArrowUp") { setRx(Math.max(8, rx - step)); e.preventDefault(); }
    if (e.key === "ArrowDown") { setRx(Math.min(88, rx + step)); e.preventDefault(); }
  };

  return (
    <div className={`stage ${className}`} tabIndex={0} role="application"
         aria-label="3D scene. Drag to orbit, or use the arrow keys."
         onPointerDown={onPointerDown} onPointerMove={onPointerMove}
         onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
         onKeyDown={onKeyDown}>
      <div className="scene" style={{ position: "absolute", left: "50%", top: "50%", transformStyle: "preserve-3d" }}>
        <div style={{ transformStyle: "preserve-3d", transform: `rotateX(${rx}deg) rotateZ(${rz}deg)` }}>
          {children}
        </div>
      </div>
      <span className="stage-hint">drag to orbit · arrow keys</span>
    </div>
  );
}
