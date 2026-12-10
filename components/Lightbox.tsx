'use client';

import { useEffect, useRef } from 'react';
import { collection } from '@/lib/config';

const pad = (n: number) => String(n).padStart(2, '0');

export default function Lightbox({ index, total, onClose, onGo }: { index: number; total: number; onClose: () => void; onGo: (i: number) => void }) {
  const p = collection[index];
  const sx = useRef<number | null>(null);
  const next = () => onGo((index + 1) % total);
  const prev = () => onGo((index - 1 + total) % total);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onGo((index + 1) % total);
      if (e.key === 'ArrowLeft') onGo((index - 1 + total) % total);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [index, total, onClose, onGo]);

  return (
    <div className="lightbox" onPointerDown={(e) => e.stopPropagation()}>
      <button className="lb-close" onClick={onClose}>
        Close <span>✕</span>
      </button>
      <div className="lb-body">
        <figure
          className="lb-art"
          onPointerDown={(e) => (sx.current = e.clientX)}
          onPointerUp={(e) => {
            if (sx.current === null) return;
            const d = e.clientX - sx.current;
            if (d < -40) next();
            if (d > 40) prev();
            sx.current = null;
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={p.photo} src={p.photo} alt={p.title} draggable={false} />
        </figure>
        <aside className="lb-card" key={index}>
          <div className="lb-no">No. {pad(index + 1)}</div>
          <h2>{p.title}</h2>
          {p.date && <div className="lb-date">{p.date}</div>}
          <div className="lb-rule" />
          <p>{p.caption}</p>
          <div className="lb-nav">
            <button onClick={prev} aria-label="Previous">
              ←
            </button>
            <span>
              {pad(index + 1)} / {pad(total)}
            </span>
            <button onClick={next} aria-label="Next">
              →
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
