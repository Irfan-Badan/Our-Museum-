'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { config } from '@/lib/config';

export default function QrPage() {
  const [url, setUrl] = useState(config.siteUrl);
  const [img, setImg] = useState('');

  useEffect(() => {
    if (!config.siteUrl) setUrl(window.location.origin);
  }, []);

  useEffect(() => {
    if (!url) return;
    QRCode.toDataURL(url, { width: 700, margin: 0, errorCorrectionLevel: 'H', color: { dark: '#1b1c1f', light: '#fbf9f5' } })
      .then(setImg)
      .catch(() => setImg(''));
  }, [url]);

  const local = /localhost|127\.0\.0\.1/.test(url);

  return (
    <main className="qr-page">
      <div className="qr-controls no-print">
        <label>
          Link inside the QR code
          <input value={url} onChange={(e) => setUrl(e.target.value)} />
        </label>
        {local && <p className="warn">This is a localhost link, so it won&apos;t open on her phone. Deploy first (see README), then open /qr on the live site.</p>}
        <button className="qr-print" onClick={() => window.print()}>
          Print the card
        </button>
      </div>

      <div className="qr-card">
        <div className="qr-eyebrow">A private exhibition</div>
        <h1>{config.title}</h1>
        <div className="qr-for">for {config.herName}</div>
        <div className="qr-box">
          {img && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={img} alt="QR code" />
          )}
          <span className="qr-heart">♡</span>
        </div>
        <p className="qr-foot">Scan to enter</p>
        <p className="qr-from">From {config.myName}</p>
      </div>
    </main>
  );
}
