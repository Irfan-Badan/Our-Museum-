// A small original illustration: a white kitten holding a heart.
export const CAT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="400" height="400">
<g stroke="#3b2f2f" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
  <ellipse cx="100" cy="188" rx="46" ry="6" fill="#3b2f2f" opacity=".08" stroke="none"/>
  <path d="M136 168 C170 172 176 138 156 128 C150 125 146 131 151 135 C160 142 156 158 134 156" fill="#fff"/>
  <ellipse cx="100" cy="150" rx="42" ry="36" fill="#fff"/>
  <path d="M58 70 L54 26 L88 46 Z" fill="#fff"/>
  <path d="M142 70 L146 26 L112 46 Z" fill="#fff"/>
  <path d="M61 58 L59 36 L77 47 Z" fill="#f7b6c2" stroke="none"/>
  <path d="M139 58 L141 36 L123 47 Z" fill="#f7b6c2" stroke="none"/>
  <ellipse cx="100" cy="84" rx="52" ry="46" fill="#fff"/>
  <ellipse cx="80" cy="86" rx="7" ry="8.5" fill="#3b2f2f" stroke="none"/>
  <ellipse cx="120" cy="86" rx="7" ry="8.5" fill="#3b2f2f" stroke="none"/>
  <circle cx="82.5" cy="83" r="2.6" fill="#fff" stroke="none"/>
  <circle cx="122.5" cy="83" r="2.6" fill="#fff" stroke="none"/>
  <ellipse cx="66" cy="101" rx="9" ry="5" fill="#f7a8b8" opacity=".75" stroke="none"/>
  <ellipse cx="134" cy="101" rx="9" ry="5" fill="#f7a8b8" opacity=".75" stroke="none"/>
  <path d="M96 97 L104 97 L100 101 Z" fill="#e8798f" stroke-width="2.5"/>
  <path d="M100 101 C99 106 93 107 91 104 M100 101 C101 106 107 107 109 104" fill="none" stroke-width="2.6"/>
  <path d="M100 172 C76 152 82 134 94 136 C98 137 100 141 100 143 C100 141 102 137 106 136 C118 134 124 152 100 172 Z" fill="#e0475f" stroke="#7a2234" stroke-width="3"/>
  <ellipse cx="80" cy="150" rx="11" ry="9" fill="#fff"/>
  <ellipse cx="120" cy="150" rx="11" ry="9" fill="#fff"/>
  <ellipse cx="82" cy="182" rx="13" ry="7" fill="#fff"/>
  <ellipse cx="118" cy="182" rx="13" ry="7" fill="#fff"/>
</g>
</svg>`;

export const CAT_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(CAT_SVG)}`;

export default function Cat({ size = 120 }: { size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={CAT_URL} width={size} height={size} alt="" draggable={false} />;
}
