import React, { useRef } from 'react';
import type { MobileInputState } from '../types';

interface TouchControlsProps {
  inputRef: React.MutableRefObject<MobileInputState>;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ inputRef }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const updateStick = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    inputRef.current.moveX = dx / maxR;
    inputRef.current.moveZ = dy / maxR;

    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    }
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    inputRef.current.moveX = 0;
    inputRef.current.moveZ = 0;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-20 flex items-end justify-between px-5 md:hidden">
      {/* Virtual thumbstick */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className="pointer-events-auto relative flex h-28 w-28 items-center justify-center rounded-full border border-slate-600/80 bg-[#0b1018]/80 touch-none"
        aria-label="Movement joystick"
      >
        <div
          ref={knobRef}
          className="h-12 w-12 rounded-full border border-[#FFE100]/70 bg-[#FFE100]/25"
        />
      </div>

      {/* Jump button */}
      <button
        type="button"
        onPointerDown={() => {
          inputRef.current.jump = true;
        }}
        onPointerUp={() => {
          inputRef.current.jump = false;
        }}
        onPointerCancel={() => {
          inputRef.current.jump = false;
        }}
        className="pointer-events-auto flex h-16 w-16 items-center justify-center rounded-full border border-amber-400/70 bg-[#0b1018]/85 text-xs font-bold text-[#FFE100] active:scale-95 touch-none"
      >
        Jump
      </button>
    </div>
  );
};
