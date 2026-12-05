import React, { useEffect, useRef, useState } from "react";
import type { WidgetNormPos, WidgetSize } from "./orbitalLayout";

type ResizeDir = "n" | "s" | "e" | "w" | "se";

interface OrbitalWidgetProps {
  widgetKey: string;
  position: WidgetNormPos;
  customSize?: WidgetSize;
  stageWidth: number;
  stageHeight: number;
  organizeMode: boolean;
  className?: string;
  /** "anywhere" allows drag from any spot on the widget (for Sector pills); "handle" skips interactive controls unless dragging handle */
  dragBehavior?: "anywhere" | "handle";
  allowActivateInOrganize?: boolean;
  resizable?: boolean;
  minWidth?: number;
  minHeight?: number;
  title?: string;
  onMove: (widgetKey: string, nextPos: WidgetNormPos) => void;
  onResize?: (widgetKey: string, nextSize: WidgetSize, nextPos: WidgetNormPos) => void;
  onActivate?: () => void;
  children: React.ReactNode;
}

const INTERACTIVE_TAGS = new Set(["BUTTON", "INPUT", "SELECT", "TEXTAREA", "OPTION", "A", "LABEL"]);

export function OrbitalWidget({
  widgetKey,
  position,
  customSize,
  stageWidth,
  stageHeight,
  organizeMode,
  className = "",
  dragBehavior = "handle",
  allowActivateInOrganize = false,
  resizable = true,
  minWidth = 68,
  minHeight = 28,
  title,
  onMove,
  onResize,
  onActivate,
  children,
}: OrbitalWidgetProps) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 120, h: 40 });
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [hoveredEdge, setHoveredEdge] = useState<ResizeDir | null>(null);
  const [activeResizeDir, setActiveResizeDir] = useState<ResizeDir | null>(null);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origCenterX: number;
    origCenterY: number;
    moved: boolean;
  } | null>(null);

  const resizeStateRef = useRef<{
    pointerId: number;
    dir: ResizeDir;
    startX: number;
    startY: number;
    origW: number;
    origH: number;
    origCenterX: number;
    origCenterY: number;
    moved: boolean;
  } | null>(null);

  const justDraggedAtRef = useRef<number>(0);

  useEffect(() => {
    const el = elRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ w: rect.width, h: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const safeW = Math.max(320, stageWidth);
  const safeH = Math.max(320, stageHeight);
  const activeW = customSize ? customSize.w : size.w;
  const activeH = customSize ? customSize.h : size.h;
  const halfW = Math.min(safeW * 0.46, Math.max(22, activeW / 2));
  const halfH = Math.min(safeH * 0.46, Math.max(14, activeH / 2));

  const minCx = halfW + 6;
  const maxCx = Math.max(minCx, safeW - halfW - 6);
  const minCy = halfH + 6;
  const maxCy = Math.max(minCy, safeH - halfH - 6);

  const cx = Math.max(minCx, Math.min(maxCx, position.nx * safeW));
  const cy = Math.max(minCy, Math.min(maxCy, position.ny * safeH));

  const canStartDrag = (target: HTMLElement): boolean => {
    if (target.closest("[data-orbital-resize]")) return false;
    if (dragBehavior === "anywhere") return true;
    if (organizeMode) return true;
    if (target.closest("[data-orbital-handle='true']")) return true;
    let cur: HTMLElement | null = target;
    while (cur && cur !== elRef.current) {
      if (INTERACTIVE_TAGS.has(cur.tagName)) return false;
      cur = cur.parentElement;
    }
    return true;
  };

  const handleResizePointerDown = (dir: ResizeDir) => (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizable || !onResize) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.stopPropagation();
    const rect = elRef.current?.getBoundingClientRect();
    const origW = customSize?.w ?? rect?.width ?? size.w;
    const origH = customSize?.h ?? rect?.height ?? size.h;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    resizeStateRef.current = {
      pointerId: e.pointerId,
      dir,
      startX: e.clientX,
      startY: e.clientY,
      origW,
      origH,
      origCenterX: cx,
      origCenterY: cy,
      moved: false,
    };
    setIsResizing(true);
    setActiveResizeDir(dir);
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rs = resizeStateRef.current;
    if (!rs || rs.pointerId !== e.pointerId || !onResize) return;
    e.stopPropagation();
    const dx = e.clientX - rs.startX;
    const dy = e.clientY - rs.startY;
    if (!rs.moved && Math.hypot(dx, dy) > 2) {
      rs.moved = true;
    }
    const maxAllowedW = Math.max(minWidth, safeW * 0.86);
    const maxAllowedH = Math.max(minHeight, safeH * 0.72);

    let nextW = rs.origW;
    let nextH = rs.origH;
    let nextCx = rs.origCenterX;
    let nextCy = rs.origCenterY;

    if (rs.dir === "e" || rs.dir === "se") {
      nextW = Math.max(minWidth, Math.min(maxAllowedW, rs.origW + dx));
      nextCx = rs.origCenterX + (nextW - rs.origW) / 2;
    } else if (rs.dir === "w") {
      nextW = Math.max(minWidth, Math.min(maxAllowedW, rs.origW - dx));
      nextCx = rs.origCenterX - (nextW - rs.origW) / 2;
    }

    if (rs.dir === "s" || rs.dir === "se") {
      nextH = Math.max(minHeight, Math.min(maxAllowedH, rs.origH + dy));
      nextCy = rs.origCenterY + (nextH - rs.origH) / 2;
    } else if (rs.dir === "n") {
      nextH = Math.max(minHeight, Math.min(maxAllowedH, rs.origH - dy));
      nextCy = rs.origCenterY - (nextH - rs.origH) / 2;
    }

    const rHalfW = Math.min(safeW * 0.46, nextW / 2);
    const rHalfH = Math.min(safeH * 0.46, nextH / 2);
    const clampedCx = Math.max(rHalfW + 6, Math.min(safeW - rHalfW - 6, nextCx));
    const clampedCy = Math.max(rHalfH + 6, Math.min(safeH - rHalfH - 6, nextCy));

    onResize(
      widgetKey,
      { w: Math.round(nextW), h: Math.round(nextH) },
      {
        nx: Number((clampedCx / safeW).toFixed(4)),
        ny: Number((clampedCy / safeH).toFixed(4)),
      },
    );
  };

  const finishResizePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rs = resizeStateRef.current;
    if (!rs || rs.pointerId !== e.pointerId) return;
    e.stopPropagation();
    resizeStateRef.current = null;
    try {
      if ((e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setIsResizing(false);
    setActiveResizeDir(null);
    if (rs.moved) {
      justDraggedAtRef.current = performance.now();
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    const target = e.target as HTMLElement | null;
    if (!target || !canStartDrag(target)) return;

    e.stopPropagation();
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origCenterX: cx,
      origCenterY: cy,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;
    if (!st.moved && Math.hypot(dx, dy) > 6) {
      st.moved = true;
      setIsDragging(true);
      try {
        elRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    if (st.moved) {
      e.stopPropagation();
      const nextCx = Math.max(minCx, Math.min(maxCx, st.origCenterX + dx));
      const nextCy = Math.max(minCy, Math.min(maxCy, st.origCenterY + dy));
      onMove(widgetKey, {
        nx: Number((nextCx / safeW).toFixed(4)),
        ny: Number((nextCy / safeH).toFixed(4)),
      });
    }
  };

  const finishPointer = (e: React.PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    try {
      if (elRef.current?.hasPointerCapture(e.pointerId)) {
        elRef.current.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setIsDragging(false);

    if (st.moved) {
      justDraggedAtRef.current = performance.now();
    }

    if (!cancelled && !st.moved && onActivate && (!organizeMode || allowActivateInOrganize)) {
      onActivate();
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (performance.now() - justDraggedAtRef.current < 180) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  const canResize = resizable && Boolean(onResize);

  return (
    <div
      ref={elRef}
      className={`orbital-widget hud-interactive ${organizeMode ? "is-organize" : ""} ${
        isDragging ? "is-dragging" : ""
      } ${isResizing ? "is-resizing" : ""} ${customSize ? "has-custom-size" : ""} ${
        canResize ? "is-resizable" : ""
      } ${className}`}
      data-resize-highlight={activeResizeDir ?? hoveredEdge ?? undefined}
      style={{
        left: Math.round(cx),
        top: Math.round(cy),
        ...(customSize
          ? {
              width: Math.round(customSize.w),
              height: Math.round(customSize.h),
              maxWidth: "none",
              maxHeight: "none",
            }
          : null),
      }}
      title={title}
      onClickCapture={handleClickCapture}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => finishPointer(e, false)}
      onPointerCancel={(e) => finishPointer(e, true)}
    >
      {children}
      {canResize && (
        <>
          <div
            className="orbital-resize-edge is-n"
            data-orbital-resize="n"
            title="Arraste a borda para redimensionar"
            onPointerEnter={() => setHoveredEdge("n")}
            onPointerLeave={() => setHoveredEdge((prev) => (prev === "n" ? null : prev))}
            onPointerDown={handleResizePointerDown("n")}
            onPointerMove={handleResizePointerMove}
            onPointerUp={finishResizePointer}
            onPointerCancel={finishResizePointer}
          />
          <div
            className="orbital-resize-edge is-s"
            data-orbital-resize="s"
            title="Arraste a borda para redimensionar"
            onPointerEnter={() => setHoveredEdge("s")}
            onPointerLeave={() => setHoveredEdge((prev) => (prev === "s" ? null : prev))}
            onPointerDown={handleResizePointerDown("s")}
            onPointerMove={handleResizePointerMove}
            onPointerUp={finishResizePointer}
            onPointerCancel={finishResizePointer}
          />
          <div
            className="orbital-resize-edge is-w"
            data-orbital-resize="w"
            title="Arraste a borda para redimensionar"
            onPointerEnter={() => setHoveredEdge("w")}
            onPointerLeave={() => setHoveredEdge((prev) => (prev === "w" ? null : prev))}
            onPointerDown={handleResizePointerDown("w")}
            onPointerMove={handleResizePointerMove}
            onPointerUp={finishResizePointer}
            onPointerCancel={finishResizePointer}
          />
          <div
            className="orbital-resize-edge is-e"
            data-orbital-resize="e"
            title="Arraste a borda para redimensionar"
            onPointerEnter={() => setHoveredEdge("e")}
            onPointerLeave={() => setHoveredEdge((prev) => (prev === "e" ? null : prev))}
            onPointerDown={handleResizePointerDown("e")}
            onPointerMove={handleResizePointerMove}
            onPointerUp={finishResizePointer}
            onPointerCancel={finishResizePointer}
          />
          <div
            className="orbital-resize-corner is-se"
            data-orbital-resize="se"
            title="Arraste a borda para redimensionar"
            onPointerEnter={() => setHoveredEdge("se")}
            onPointerLeave={() => setHoveredEdge((prev) => (prev === "se" ? null : prev))}
            onPointerDown={handleResizePointerDown("se")}
            onPointerMove={handleResizePointerMove}
            onPointerUp={finishResizePointer}
            onPointerCancel={finishResizePointer}
          />
        </>
      )}
    </div>
  );
}
