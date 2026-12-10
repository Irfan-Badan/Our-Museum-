'use client';

import { config } from '@/lib/config';

export default function Letter({ onClose }: { onClose: () => void }) {
  return (
    <div className="letter-back" onPointerDown={(e) => e.stopPropagation()}>
      <article className="letter">
        <div className="seal" aria-hidden />
        <h2>{config.letterTitle}</h2>
        {config.letter.map((p, i) => (
          <p key={i} style={{ animationDelay: `${0.5 + i * 0.35}s` }}>
            {p}
          </p>
        ))}
        <div className="sign" style={{ animationDelay: `${0.6 + config.letter.length * 0.35}s` }}>
          {config.letterSign}
        </div>
        <button className="letter-close" onClick={onClose}>
          Return to the gallery
        </button>
      </article>
    </div>
  );
}
