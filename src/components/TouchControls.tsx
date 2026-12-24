import React, { useCallback, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, ArrowUp } from 'lucide-react';
import type { InputState, OrientationMode, PowerState } from '../game/types';

interface TouchControlsProps {
  orientation: OrientationMode;
  powerState: PowerState;
  onInput: (next: Partial<InputState>) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  orientation,
  powerState,
  onInput,
}) => {
  const [leftActive, setLeftActive] = useState(false);
  const [rightActive, setRightActive] = useState(false);
  const [jumpActive, setJumpActive] = useState(false);
  const [fireActive, setFireActive] = useState(false);
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const activeDpadPointers = useRef<Map<number, 'left' | 'right'>>(new Map());

  const syncDpad = useCallback(() => {
    let l = false;
    let r = false;
    activeDpadPointers.current.forEach((dir) => {
      if (dir === 'left') l = true;
      if (dir === 'right') r = true;
    });
    setLeftActive(l);
    setRightActive(r);
    onInput({ left: l, right: r });
  }, [onInput]);

  const dirFromEvent = (e: React.PointerEvent<HTMLDivElement>): 'left' | 'right' => {
    const rect = dpadRef.current?.getBoundingClientRect();
    if (!rect) return 'left';
    const mid = rect.left + rect.width / 2;
    return e.clientX < mid ? 'left' : 'right';
  };

  const handleDpadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activeDpadPointers.current.set(e.pointerId, dirFromEvent(e));
    syncDpad();
  };

  const handleDpadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeDpadPointers.current.has(e.pointerId)) return;
    const nextDir = dirFromEvent(e);
    if (activeDpadPointers.current.get(e.pointerId) !== nextDir) {
      activeDpadPointers.current.set(e.pointerId, nextDir);
      syncDpad();
    }
  };

  const handleDpadUp = (e: React.PointerEvent<HTMLDivElement>) => {
    activeDpadPointers.current.delete(e.pointerId);
    syncDpad();
  };

  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setJumpActive(true);
    onInput({ jump: true });
  };

  const handleJumpUp = () => {
    setJumpActive(false);
    onInput({ jump: false });
  };

  const handleFireDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setFireActive(true);
    onInput({ fire: true });
  };

  const handleFireUp = () => {
    setFireActive(false);
    onInput({ fire: false });
  };

  const canFire = powerState === 'fire';

  // PORTRAIT MODE: Dedicated comfortable bottom arcade controller deck (never blocks canvas!)
  if (orientation === 'portrait') {
    return (
      <div
        className="w-full h-full bg-slate-950 border-t-4 border-slate-800 safe-bottom safe-x flex items-center justify-between gap-4 px-5 py-4"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(56,189,248,0.08), transparent 45%), radial-gradient(circle at 80% 80%, rgba(250,204,21,0.08), transparent 45%)',
        }}
      >
        {/* Left/Right slide-enabled D-Pad */}
        <div
          ref={dpadRef}
          onPointerDown={handleDpadDown}
          onPointerMove={handleDpadMove}
          onPointerUp={handleDpadUp}
          onPointerCancel={handleDpadUp}
          className="touch-btn flex items-center gap-2.5 bg-slate-900/90 border-2 border-slate-700 p-2 rounded-2xl shadow-inner"
          aria-label="Kontrol Arah Kiri dan Kanan"
        >
          <div
            className={`touch-btn w-16 h-16 rounded-xl flex items-center justify-center border-2 ${
              leftActive
                ? 'bg-sky-400 border-sky-200 text-slate-950 touch-btn-active'
                : 'bg-slate-800 border-slate-600 text-slate-100'
            }`}
          >
            <ChevronLeft className="w-9 h-9 stroke-[2.8]" />
          </div>
          <div
            className={`touch-btn w-16 h-16 rounded-xl flex items-center justify-center border-2 ${
              rightActive
                ? 'bg-sky-400 border-sky-200 text-slate-950 touch-btn-active'
                : 'bg-slate-800 border-slate-600 text-slate-100'
            }`}
          >
            <ChevronRight className="w-9 h-9 stroke-[2.8]" />
          </div>
        </div>

        {/* Action buttons: Fire + Jump */}
        <div className="flex items-end gap-3.5">
          <button
            type="button"
            onPointerDown={handleFireDown}
            onPointerUp={handleFireUp}
            onPointerCancel={handleFireUp}
            aria-label="Tembak Api"
            className={`touch-btn w-15 h-15 rounded-full flex flex-col items-center justify-center border-2 font-pixel text-[8px] ${
              canFire
                ? fireActive
                  ? 'bg-orange-400 border-amber-200 text-slate-950 touch-btn-active'
                  : 'bg-orange-600 border-orange-300 text-white shadow-[0_4px_0_#7c2d12]'
                : 'bg-slate-800/70 border-slate-700 text-slate-500'
            }`}
          >
            <Flame className="w-6 h-6 mb-0.5" />
            <span>API</span>
          </button>

          <button
            type="button"
            onPointerDown={handleJumpDown}
            onPointerUp={handleJumpUp}
            onPointerCancel={handleJumpUp}
            aria-label="Lompat"
            className={`touch-btn w-22 h-22 rounded-full flex flex-col items-center justify-center border-2 font-pixel text-[9px] ${
              jumpActive
                ? 'bg-amber-300 border-white text-slate-950 touch-btn-active'
                : 'bg-amber-400 border-amber-200 text-slate-950 shadow-[0_5px_0_#92400e]'
            }`}
          >
            <ArrowUp className="w-9 h-9 stroke-[3]" />
            <span>LOMPAT</span>
          </button>
        </div>
      </div>
    );
  }

  // LANDSCAPE MODE: Sleek translucent corner overlays leaving the center playfield crystal clear
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between safe-x safe-bottom pb-2 sm:pb-3 px-3 sm:px-4">
      {/* Left/Right slide-enabled D-Pad */}
      <div
        ref={dpadRef}
        onPointerDown={handleDpadDown}
        onPointerMove={handleDpadMove}
        onPointerUp={handleDpadUp}
        onPointerCancel={handleDpadUp}
        className="pointer-events-auto touch-btn flex items-center gap-1.5 sm:gap-2 bg-slate-950/55 border border-white/25 p-1.5 rounded-2xl"
        aria-label="Kontrol Arah Kiri dan Kanan"
      >
        <div
          className={`touch-btn w-13 h-13 sm:w-15 sm:h-15 rounded-xl flex items-center justify-center border-2 ${
            leftActive
              ? 'bg-sky-400/95 border-white text-slate-950 touch-btn-active'
              : 'bg-slate-900/60 border-white/30 text-white'
          }`}
        >
          <ChevronLeft className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.8]" />
        </div>
        <div
          className={`touch-btn w-13 h-13 sm:w-15 sm:h-15 rounded-xl flex items-center justify-center border-2 ${
            rightActive
              ? 'bg-sky-400/95 border-white text-slate-950 touch-btn-active'
              : 'bg-slate-900/60 border-white/30 text-white'
          }`}
        >
          <ChevronRight className="w-7 h-7 sm:w-8 sm:h-8 stroke-[2.8]" />
        </div>
      </div>

      {/* Right Action Buttons */}
      <div className="pointer-events-auto flex items-end gap-2.5 sm:gap-3">
        <button
          type="button"
          onPointerDown={handleFireDown}
          onPointerUp={handleFireUp}
          onPointerCancel={handleFireUp}
          aria-label="Tembak Api"
          className={`touch-btn w-12 h-12 sm:w-14 sm:h-14 rounded-full flex flex-col items-center justify-center border-2 font-pixel text-[7px] ${
            canFire
              ? fireActive
                ? 'bg-orange-400/95 border-white text-slate-950 touch-btn-active'
                : 'bg-orange-600/80 border-orange-200/80 text-white'
              : 'bg-slate-950/35 border-white/20 text-white/40'
          }`}
        >
          <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
          <span>API</span>
        </button>

        <button
          type="button"
          onPointerDown={handleJumpDown}
          onPointerUp={handleJumpUp}
          onPointerCancel={handleJumpUp}
          aria-label="Lompat"
          className={`touch-btn w-16 h-16 sm:w-19 sm:h-19 rounded-full flex flex-col items-center justify-center border-2 font-pixel text-[7px] sm:text-[8px] ${
            jumpActive
              ? 'bg-amber-300 border-white text-slate-950 touch-btn-active'
              : 'bg-amber-400/85 border-amber-100 text-slate-950 shadow-[0_4px_0_rgba(120,53,15,0.85)]'
          }`}
        >
          <ArrowUp className="w-7 h-7 sm:w-8 sm:h-8 stroke-[3]" />
          <span>LOMPAT</span>
        </button>
      </div>
    </div>
  );
};
