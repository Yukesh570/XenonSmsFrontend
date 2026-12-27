import type React from "react";

/**
 * Returns touch event handlers that trigger `onTrigger(x, y)` on a double-tap
 * (two taps within 300ms and 25px), leaving long-press free for native text selection.
 */
export function getDoubleTapProps(
  onTrigger: (x: number, y: number) => void,
  doubleTapDelay = 300
) {
  let lastTapTime = 0;
  let lastTapPos: { x: number; y: number } | null = null;
  let startPos: { x: number; y: number } | null = null;
  let moved = false;

  return {
    onTouchStart: (e: React.TouchEvent) => {
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      startPos = { x: touch.clientX, y: touch.clientY };
      moved = false;
    },
    onTouchMove: (e: React.TouchEvent) => {
      if (!startPos || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = Math.abs(touch.clientX - startPos.x);
      const dy = Math.abs(touch.clientY - startPos.y);
      if (dx > 10 || dy > 10) {
        moved = true;
      }
    },
    onTouchEnd: (e: React.TouchEvent) => {
      if (moved || !startPos || e.changedTouches.length !== 1) {
        startPos = null;
        return;
      }
      const touch = e.changedTouches[0];
      const x = touch.clientX;
      const y = touch.clientY;
      const now = Date.now();

      if (
        lastTapPos &&
        now - lastTapTime <= doubleTapDelay &&
        Math.abs(x - lastTapPos.x) <= 25 &&
        Math.abs(y - lastTapPos.y) <= 25
      ) {
        lastTapTime = 0;
        lastTapPos = null;
        startPos = null;
        window.getSelection()?.removeAllRanges();
        onTrigger(x, y);
      } else {
        lastTapTime = now;
        lastTapPos = { x, y };
        startPos = null;
      }
    },
    onTouchCancel: () => {
      startPos = null;
      moved = false;
    },
    onDoubleClick: (e: React.MouseEvent) => {
      if (typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches) {
        window.getSelection()?.removeAllRanges();
        onTrigger(e.clientX, e.clientY);
      }
    },
  };
}
