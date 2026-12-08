// Simbolo da marca: torre de vigia sobre a serra, num selo arredondado
// com o gradiente de acento da interface.
export function BrandMark({ tamanho = 36 }) {
  return (
    <svg viewBox="0 0 40 40" width={tamanho} height={tamanho} aria-hidden="true">
      <defs>
        <linearGradient id="marca-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--acento-2)" />
          <stop offset="1" stopColor="var(--acento)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="12" fill="url(#marca-grad)" />
      <path d="M5 32 L13.5 21 L18 25.5 L25 15.5 L35 32 Z" fill="#fff" opacity=".95" />
      <path
        d="M25 6.5 L21.5 10 H28.5 Z M22.3 10 V13.5 H27.7 V10 M23 13.5 L21.7 21 M27 13.5 L28.3 21"
        fill="none" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"
      />
    </svg>
  );
}
