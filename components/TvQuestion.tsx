'use client';

import { useMemo, useRef, useState } from 'react';
import Cat from './Cat';
import { config } from '@/lib/config';

/** The zoomed-in TV screen: "Do you love me?" with a Yes button and a No button that runs away. */
export function TvQuestion({ onYes, onClose }: { onYes: () => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [noPos, setNoPos] = useState<{ x: number; y: number } | null>(null);
  const [tries, setTries] = useState(0);

  const dodge = () => {
    const b = box.current?.getBoundingClientRect();
    if (!b) return;
    const x = 0.08 + Math.random() * 0.74;
    const y = 0.55 + Math.random() * 0.3;
    setNoPos({ x: x * b.width, y: y * b.height });
    setTries((t) => t + 1);
  };

  const taunt = tries > 0 ? config.tv.noTaunts[(tries - 1) % config.tv.noTaunts.length] : '';

  return (
    <div className="tv-overlay" onPointerDown={(e) => e.stopPropagation()}>
      <div className="tv-bezel">
        <div className="tv-screen" ref={box}>
          <button className="tv-close" onClick={onClose} aria-label="Close">
            ✕
          </button>
          <div className="tv-cat">
            <Cat size={118} />
          </div>
          <h2 className="tv-q">{config.tv.question}</h2>
          <p className="tv-taunt">{taunt}</p>
          <div className="tv-buttons">
            <button className="tv-yes" onClick={onYes} style={{ transform: `scale(${1 + Math.min(tries, 5) * 0.08})` }}>
              {config.tv.yes}
            </button>
            {!noPos && (
              <button className="tv-no" onPointerEnter={dodge} onClick={dodge}>
                {config.tv.no}
              </button>
            )}
          </div>
          {noPos && (
            <button className="tv-no floating" style={{ left: noPos.x, top: noPos.y }} onPointerEnter={dodge} onClick={dodge}>
              {config.tv.no}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const HEART = 'M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.6.7-1.4 2.2-2.6 4.3-2.6 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z';
const COLORS = ['#e0245e', '#ff6f91', '#ffb3c6', '#c9184a', '#ff8fab', '#f5c2cf'];

/** A shower of hearts over the whole screen. */
export function HeartShower({ message }: { message: string }) {
  const hearts = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        left: Math.random() * 100,
        size: 14 + Math.random() * 34,
        delay: Math.random() * 1.8,
        dur: 2.6 + Math.random() * 2.2,
        sway: (Math.random() - 0.5) * 120,
        rot: (Math.random() - 0.5) * 70,
        color: COLORS[i % COLORS.length],
      })),
    [],
  );
  return (
    <div className="hearts" onPointerDown={(e) => e.stopPropagation()}>
      {hearts.map((h, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          className="heart"
          style={
            {
              left: `${h.left}%`,
              width: h.size,
              height: h.size,
              animationDelay: `${h.delay}s`,
              animationDuration: `${h.dur}s`,
              '--sway': `${h.sway}px`,
              '--rot': `${h.rot}deg`,
            } as React.CSSProperties
          }
        >
          <path d={HEART} fill={h.color} />
        </svg>
      ))}
      <div className="hearts-message">
        <svg viewBox="0 0 24 24" width="64" height="64">
          <path d={HEART} fill="#e0245e" />
        </svg>
        <p>{message}</p>
      </div>
    </div>
  );
}
