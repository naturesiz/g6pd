import type { ReactNode } from 'react'

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    className="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
)

export const CameraIcon = () => (
  <Icon>
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
    <circle cx="12" cy="13" r="3.5" />
  </Icon>
)
export const HomeIcon = () => (
  <Icon>
    <path d="m3.5 11.5 8.5-7.5 8.5 7.5" />
    <path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9M10 20v-5h4v5" />
  </Icon>
)
export const PhotoIcon = () => (
  <Icon>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="m4 17 5-5 4 4 3-3 4 4" />
    <circle cx="15.5" cy="8.5" r="1.3" />
  </Icon>
)
export const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 5 5" />
  </Icon>
)
export const BeanIcon = () => (
  <Icon>
    <path d="M5 9c0-3.5 3-5.5 6-4.5 2 .7 2.5 2.3 4.5 2.8 3 .8 4.5 3 4 6-.6 3.7-4 6.2-8 5.700C7 18.4 5 13.5 5 9Z" />
    <path d="M8 8.5c.2 1.5.8 2.7 1.8 3.5" />
  </Icon>
)
export const HelpIcon = () => (
  <Icon>
    <path d="M12 20S4 15.5 4 9.5A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.5C20 15.5 12 20 12 20Z" />
  </Icon>
)
/** Her sonucun rengi dışında kendi biçimi de vardır: sekizgen, üçgen, daire. */
export const StopIcon = () => (
  <Icon>
    <path d="M8 3h8l5 5v8l-5 5H8l-5-5V8Z" />
    <path d="m9 9 6 6m0-6-6 6" />
  </Icon>
)
export const AskIcon = () => (
  <Icon>
    <path d="M12 3.5 22 20H2Z" />
    <path d="M12 10v4.5m0 2.5v.1" />
  </Icon>
)
export const InfoIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5.5m0-9v.1" />
  </Icon>
)
export const CheckIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="m8 12.5 3 3 5.5-6" />
  </Icon>
)
export const BlurIcon = () => (
  <Icon>
    <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6Z" />
    <path d="M4 4l16 16" />
  </Icon>
)
export const MenuIcon = () => (
  <Icon>
    <path d="M7 3v7a2.5 2.5 0 0 1-5 0V3M4.5 3v18M17 3c-2.5 1.5-3 4-3 7 0 2 1 3 3 3Zm0 0v18" />
  </Icon>
)
export const ScanIcon = () => (
  <Icon>
    <path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M7 9h10M7 12.5h10M7 16h6" />
  </Icon>
)
export const TextIcon = () => (
  <Icon>
    <path d="M5 7h14M5 12h14M5 17h8" />
  </Icon>
)
