// SPDX-License-Identifier: AGPL-3.0-only
// Line icons in one weight, drawn on a 24 grid. Decorative: the control they sit in carries the label.

import type { ComponentChildren } from 'preact';

function Svg({ children, size = 16, stroke = 1.75 }: { children: ComponentChildren; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

interface IconProps {
  size?: number;
}

export const IconChevronDown = ({ size }: IconProps) => <Svg size={size}><path d="m6 9 6 6 6-6" /></Svg>;
export const IconChevronRight = ({ size }: IconProps) => <Svg size={size} stroke={2}><path d="m9 6 6 6-6 6" /></Svg>;
export const IconChevronLeft = ({ size }: IconProps) => <Svg size={size} stroke={2}><path d="m15 6-6 6 6 6" /></Svg>;
export const IconPlus = ({ size }: IconProps) => <Svg size={size} stroke={2}><path d="M12 5v14M5 12h14" /></Svg>;
export const IconPlusCircle = ({ size }: IconProps) => <Svg size={size}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></Svg>;
export const IconMinus = ({ size }: IconProps) => <Svg size={size} stroke={2}><path d="M5 12h14" /></Svg>;
export const IconTrash = ({ size }: IconProps) => <Svg size={size}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></Svg>;
export const IconUp = ({ size }: IconProps) => <Svg size={size}><path d="M12 19V5M6 11l6-6 6 6" /></Svg>;
export const IconDown = ({ size }: IconProps) => <Svg size={size}><path d="M12 5v14M6 13l6 6 6-6" /></Svg>;
export const IconEye = ({ size }: IconProps) => <Svg size={size}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Svg>;
export const IconEyeOff = ({ size }: IconProps) => <Svg size={size}><path d="M3 3l18 18M10.6 5.1A10.9 10.9 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.3 17.3 0 0 0 2 12s3.6 7 10 7a10.5 10.5 0 0 0 4.3-.9M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Svg>;
export const IconDownload = ({ size }: IconProps) => <Svg size={size} stroke={2}><path d="M12 4v11M7 11l5 5 5-5M5 20h14" /></Svg>;
export const IconCopy = ({ size }: IconProps) => <Svg size={size}><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" /></Svg>;
export const IconDuplicate = ({ size }: IconProps) => <Svg size={size}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M4 16V6.5A2.5 2.5 0 0 1 6.5 4H16M14 11v6M11 14h6" /></Svg>;
export const IconExternal = ({ size }: IconProps) => <Svg size={size}><path d="M14 4h6v6M20 4l-9 9M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></Svg>;
export const IconCheck = ({ size }: IconProps) => <Svg size={size} stroke={2.2}><path d="m5 12.5 4.5 4.5L19 7.5" /></Svg>;
export const IconCheckCircle = ({ size }: IconProps) => <Svg size={size}><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.7 2.7L16 9.5" /></Svg>;
export const IconAlert = ({ size }: IconProps) => <Svg size={size}><path d="M12 4 2.8 19.5h18.4L12 4ZM12 10v4.5M12 17.2v.1" /></Svg>;
export const IconFit = ({ size }: IconProps) => <Svg size={size}><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></Svg>;
export const IconDoc = ({ size }: IconProps) => <Svg size={size}><path d="M7 3h7l5 5v11.5A1.5 1.5 0 0 1 17.5 21h-10.5A1.5 1.5 0 0 1 5.5 19.5v-15A1.5 1.5 0 0 1 7 3ZM14 3v5h5" /></Svg>;
export const IconCode = ({ size }: IconProps) => <Svg size={size}><path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" /></Svg>;
export const IconReset = ({ size }: IconProps) => <Svg size={size}><path d="M4 12a8 8 0 1 0 2.3-5.6M4 5v4h4" /></Svg>;
export const IconUndo = ({ size }: IconProps) => <Svg size={size}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></Svg>;
export const IconEllipsis = ({ size }: IconProps) => (
  <svg width={size ?? 16} height={size ?? 16} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    <circle cx="5.5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="18.5" cy="12" r="1.7" />
  </svg>
);
export const IconHelp = ({ size }: IconProps) => <Svg size={size}><circle cx="12" cy="12" r="9" /><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.8M12 17.2v.1" /></Svg>;
export const IconUser = ({ size }: IconProps) => <Svg size={size}><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20a7 7 0 0 1 14 0" /></Svg>;
export const IconBriefcase = ({ size }: IconProps) => <Svg size={size}><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5M3.5 13h17" /></Svg>;
export const IconCap = ({ size }: IconProps) => <Svg size={size}><path d="m2.5 9.5 9.5-4.5 9.5 4.5-9.5 4.5-9.5-4.5ZM6.5 11.5v4.5c1.5 1.5 3.5 2 5.5 2s4-.5 5.5-2v-4.5M21.5 9.5v5" /></Svg>;
export const IconWrench = ({ size }: IconProps) => <Svg size={size}><path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L4 17v3h3l5.2-5.2a4 4 0 0 0 5.3-5.3l-2.5 2.5-2-2 2.5-2.5Z" /></Svg>;
export const IconList = ({ size }: IconProps) => <Svg size={size}><path d="M9 7h11M9 12h11M9 17h11M4.5 7h.1M4.5 12h.1M4.5 17h.1" /></Svg>;
export const IconSparkle = ({ size }: IconProps) => <Svg size={size}><path d="M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5l2.5 2.5M15 15l2.5 2.5M17.5 6.5 15 9M9 15l-2.5 2.5" /></Svg>;
export const IconParagraph = ({ size }: IconProps) => <Svg size={size}><path d="M5 6h14M5 10h14M5 14h14M5 18h8" /></Svg>;
export const IconFolder = ({ size }: IconProps) => <Svg size={size}><path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7Z" /></Svg>;
