// Simbolo da marca: torre de vigia sobre a serra, numa placa cor de brasa.
export function BrandMark({ tamanho = 38 }) {
  return (
    <svg viewBox="0 0 40 40" width={tamanho} height={tamanho} aria-hidden="true">
      <rect x="1" y="1" width="38" height="38" rx="9" fill="var(--brasa)" />
      <path d="M4 33 L13 21 L18 26 L25 15 L36 33 Z" fill="#160b04" opacity=".9" />
      <path
        d="M25 6 L21 10 H29 Z M22 10 V14 H28 V10 M23 14 L21.5 22 M27 14 L28.5 22 M22.3 18 H27.7"
        fill="none" stroke="#160b04" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round"
      />
    </svg>
  );
}
