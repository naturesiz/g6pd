/** Açılmış bakla: kalın kabuk, beyaz iç, beş iri tane */
export const BeanPod = () => (
  <svg className="pod" viewBox="0 0 360 190" role="img" aria-label="Açılmış bakla çizimi">
    <path d="M14 122C40 50 140 14 236 26c50 6 84 22 104 12 8-4 12 4 6 12-22 32-40 78-92 104C176 192 40 190 14 122Z" fill="#5f8f2f" />
    <path d="M14 122c22 58 158 66 240 32 52-26 70-72 92-104-20 26-50 62-104 80C164 156 52 158 14 122Z" fill="#456f1f" />
    <path d="M34 118C62 66 146 38 232 46c34 3 58 12 78 14-18 24-36 56-76 72C166 158 62 160 34 118Z" fill="#eef3d6" />
    {[
      [76, 112, -24],
      [122, 94, -18],
      [170, 84, -8],
      [218, 82, 4],
      [262, 80, 10],
    ].map(([x, y, r], i) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${r}) scale(${1 - Math.abs(i - 2) * 0.09})`}>
        <ellipse cx="2" cy="6" rx="25" ry="29" fill="#c3cf95" />
        <path d="M-23 0C-23-20-11-30 2-29c15 1 24 13 23 30S13 29-1 28-23 16-23 0Z" fill="#a9cc5a" />
        <path d="M-23 0C-23 16-15 27-1 28s25-10 26-27C19 14 8 19-3 18S-20 10-23 0Z" fill="#8ab33f" />
        <path d="M-9-27C-3-31 8-30 13-25" stroke="#3a4a1c" strokeWidth="5" strokeLinecap="round" fill="none" />
        <ellipse cx="-10" cy="-10" rx="4" ry="8" transform="rotate(25 -10 -10)" fill="#d6e89f" />
      </g>
    ))}
  </svg>
)
