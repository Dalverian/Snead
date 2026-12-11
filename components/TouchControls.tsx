import React, { useEffect, useRef } from 'react';
import type { MobileInputState } from '../types';
import { hapticTap } from '../hooks/useAndroidFeatures';
import { CameraResetIcon } from './Icons';

interface TouchControlsProps {
  visible: boolean;
  inputRef: React.MutableRefObject<MobileInputState>;
}

export const TouchControls: React.FC<TouchControlsProps> = ({ visible, inputRef }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const stickPointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);

  const resetStick = () => {
    stickPointerIdRef.current = null;
    inputRef.current.moveX = 0;
    inputRef.current.moveZ = 0;
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  useEffect(() => {
    if (!visible) {
      resetStick();
      jumpPointerIdRef.current = null;
      inputRef.current.jump = false;
    }
    return () => {
      inputRef.current.moveX = 0;
      inputRef.current.moveZ = 0;
      inputRef.current.jump = false;
    };
  }, [visible, inputRef]);

  if (!visible) return null;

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

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between safe-x safe-bottom pb-5 px-4 sm:px-7"
      aria-label="Touch game controls"
    >
      {/* Left Virtual Thumbstick */}
      <div
        ref={padRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (stickPointerIdRef.current !== null) return;
          stickPointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateStick(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          if (stickPointerIdRef.current === e.pointerId) {
            updateStick(e.clientX, e.clientY);
          }
        }}
        onPointerUp={(e) => {
          e.stopPropagation();
          if (stickPointerIdRef.current === e.pointerId) {
            resetStick();
          }
        }}
        onPointerCancel={(e) => {
          e.stopPropagation();
          if (stickPointerIdRef.current === e.pointerId) {
            resetStick();
          }
        }}
        className="pointer-events-auto relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full border-2 border-slate-500/75 bg-[#0b1018]/80 shadow-lg touch-none select-none"
        role="slider"
        aria-label="Movement joystick"
        aria-valuetext="Virtual thumbstick"
      >
        <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-slate-600/50" />
        <div
          ref={knobRef}
          className="pointer-events-none h-12 w-12 sm:h-14 sm:w-14 rounded-full border-2 border-[#FFE100]/85 bg-[#FFE100]/30 shadow-md"
        />
      </div>

      {/* Right Thumb Action Cluster (Recenter Camera + Jump) */}
      <div className="pointer-events-none flex flex-col items-end gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            hapticTap();
            inputRef.current.recenterCamera = true;
          }}
          onPointerUp={(e) => e.stopPropagation()}
          onPointerCancel={(e) => e.stopPropagation()}
          aria-label="Recenter camera behind technician"
          title="Recenter camera"
          className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-500/80 bg-[#0b1018]/85 text-slate-200 active:scale-95 active:bg-slate-800 shadow-lg touch-none select-none cursor-pointer"
        >
          <CameraResetIcon className="w-5 h-5" />
        </button>

        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation();
            jumpPointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            inputRef.current.jump = true;
            hapticTap();
          }}
          onPointerMove={(e) => e.stopPropagation()}
          onPointerUp={(e) => {
            e.stopPropagation();
            if (jumpPointerIdRef.current === e.pointerId) {
              jumpPointerIdRef.current = null;
              inputRef.current.jump = false;
            }
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            if (jumpPointerIdRef.current === e.pointerId) {
              jumpPointerIdRef.current = null;
              inputRef.current.jump = false;
            }
          }}
          className="pointer-events-auto flex h-[72px] w-[72px] items-center justify-center rounded-full border-2 border-[#FFE100]/80 bg-[#0b1018]/88 font-display text-sm font-bold text-[#FFE100] active:scale-95 active:bg-[#FFE100]/20 shadow-lg touch-none select-none cursor-pointer"
        >
          JUMP
        </button>
      </div>
    </div>
  );
};
