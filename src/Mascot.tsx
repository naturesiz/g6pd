import type { ReactNode } from 'react'

/** Uygulamanın karakteri: korunması gereken alyuvar. Yüzü sonuca göre değişir. */
export type Mood = 'hello' | 'look' | 'stop' | 'ask' | 'squint' | 'calm'

const INK = '#4a1230'

const EYES = {
  open: (
    <g fill={INK}>
      <ellipse cx="82" cy="92" rx="7" ry="9" />
      <ellipse cx="118" cy="92" rx="7" ry="9" />
      <circle cx="84.5" cy="88.5" r="2.6" fill="#fff" />
      <circle cx="120.5" cy="88.5" r="2.6" fill="#fff" />
    </g>
  ),
  squint: <path d="M74 88l14 5-14 5M126 88l-14 5 14 5" />,
}

const FACES: Record<Mood, ReactNode> = {
  hello: <path d="M86 109c5 11 23 11 28 0Z" fill={INK} />,
  look: <path d="M93 112h14" />,
  stop: (
    <>
      <path d="M70 82l16-7M130 82l-16-7" />
      <ellipse cx="100" cy="115" rx="8" ry="9" fill={INK} />
    </>
  ),
  ask: <path d="M72 78c4-4 9-5 14-3M114 70c5-3 10-2 14 2M91 114c5-5 13-5 18 0" />,
  squint: <path d="M88 114c4-4 8 4 12 0s8 4 12 0" />,
  calm: <path d="M89 111c6 6 16 6 22 0" />,
}

const arm = (d: string) => (
  <>
    <path d={d} stroke="#fff" strokeWidth="19" />
    <path d={d} stroke="#ee6f79" strokeWidth="11" />
  </>
)

const ARMS: Record<Mood, ReactNode> = {
  hello: (
    <>
      <g className="wave">{arm('M158 92c14-6 20-18 21-34')}</g>
      {arm('M42 108c-13 4-18 13-18 24')}
    </>
  ),
  look: arm('M42 112c-12 5-16 12-16 22'),
  stop: (
    <>
      {arm('M156 88c14-6 20-16 22-30')}
      {arm('M44 88c-14-6-20-16-22-30')}
    </>
  ),
  ask: (
    <>
      {arm('M156 116c8 14 0 24-22 20')}
      {arm('M42 108c-13 4-18 13-18 24')}
    </>
  ),
  squint: (
    <>
      {arm('M158 108c13 4 18 13 18 24')}
      {arm('M42 108c-13 4-18 13-18 24')}
    </>
  ),
  calm: (
    <>
      {arm('M158 108c13 4 18 13 18 24')}
      {arm('M42 108c-13 4-18 13-18 24')}
    </>
  ),
}

export const Mascot = ({ mood }: { mood: Mood }) => (
  <svg className={`mascot ${mood}`} viewBox="0 0 200 184" aria-hidden="true">
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      {arm('M82 152v18')}
      {arm('M118 152v18')}
      {ARMS[mood]}
      <ellipse cx="100" cy="98" rx="68" ry="63" fill="#fff" />
      <ellipse cx="100" cy="98" rx="63" ry="58" fill="#ee6f79" />
      <ellipse cx="100" cy="101" rx="47" ry="41" fill="#dd5564" />
      <ellipse cx="100" cy="104" rx="45" ry="37" fill="#f58b90" />
      <path d="M57 66c7-9 16-14 27-16" stroke="#ffc9c9" strokeWidth="7" />
      <g fill="#ee6f79">
        <ellipse cx="70" cy="107" rx="7" ry="5" />
        <ellipse cx="130" cy="107" rx="7" ry="5" />
      </g>
      <g stroke={INK} strokeWidth="5">
        <g strokeWidth={mood === 'squint' ? 5 : 0}>{mood === 'squint' ? EYES.squint : EYES.open}</g>
        {FACES[mood]}
      </g>
      {mood === 'look' && (
        <g className="lens">
          <path d="M146 122l22 26" stroke="#fff" strokeWidth="18" />
          <path d="M146 122l22 26" stroke="#3b2163" strokeWidth="11" />
          <circle cx="124" cy="96" r="29" fill="#fff" fillOpacity="0.35" stroke="#fff" strokeWidth="13" />
          <circle cx="124" cy="96" r="29" stroke="#3b2163" strokeWidth="7" />
          <ellipse cx="120" cy="94" rx="11" ry="14" fill={INK} />
          <circle cx="124" cy="88" r="4" fill="#fff" />
        </g>
      )}
    </g>
  </svg>
)
