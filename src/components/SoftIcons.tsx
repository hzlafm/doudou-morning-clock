import React from 'react';
import type { EventIconId } from '../core/types';

interface IconProps {
  size?: number;
  className?: string;
}

export const SoftEventIcon: React.FC<{ iconId: EventIconId; size?: number }> = ({
  iconId,
  size = 28,
}) => {
  switch (iconId) {
    case 'sun_wake':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="7.5" fill="#F6BE4F" />
          <circle cx="14" cy="14" r="2.4" fill="#FFE39E" opacity="0.7" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect
              key={deg}
              x="14.7"
              y="2.5"
              width="2.6"
              height="4.4"
              rx="1.3"
              fill="#F3A93B"
              transform={`rotate(${deg} 16 16)`}
            />
          ))}
        </svg>
      );
    case 'cardigan_dress':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M9.5 6.5L16 9.5L22.5 6.5L28 11.5L24.2 15.5L22 13.8V25.5H10V13.8L7.8 15.5L4 11.5L9.5 6.5Z"
            fill="#F4C96B"
            stroke="#D99B38"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="14.5" r="1.3" fill="#C97A3B" />
          <circle cx="16" cy="19.5" r="1.3" fill="#C97A3B" />
        </svg>
      );
    case 'toothbrush_wash':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="17" width="24" height="5.2" rx="2.6" fill="#68C3B7" />
          <rect x="5.5" y="10.5" width="10.5" height="6.5" rx="2.5" fill="#F4FBFA" stroke="#AEDCD6" strokeWidth="1.3" />
          <circle cx="19" cy="11.5" r="3" fill="#BCE8F5" />
          <circle cx="24" cy="13.5" r="2" fill="#BCE8F5" />
        </svg>
      );
    case 'waterdrop_toilet':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M16 4.5C21 10.8 23.8 14.8 23.8 18.6C23.8 23 20.3 26.5 16 26.5C11.7 26.5 8.2 23 8.2 18.6C8.2 14.8 11 10.8 16 4.5Z"
            fill="#75BFE0"
          />
          <ellipse cx="13.4" cy="18.2" rx="2" ry="3.2" transform="rotate(-18 13.4 18.2)" fill="#CBEBF9" opacity="0.75" />
        </svg>
      );
    case 'porridge_breakfast':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5.5 15H26.5C26.2 21.6 21.8 25.5 16 25.5C10.2 25.5 5.8 21.6 5.5 15Z" fill="#7AB897" />
          <ellipse cx="16" cy="15" rx="10.5" ry="3.4" fill="#FCE6AC" stroke="#649F80" strokeWidth="1.2" />
          <path d="M20 9.5L24.5 6.5" stroke="#D59B62" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'backpack_shoes':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M12 7.5C12 5.6 13.8 4 16 4C18.2 4 20 5.6 20 7.5" stroke="#C98A2E" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="7.5" y="7.5" width="17" height="19" rx="6" fill="#F4BE52" stroke="#D2952A" strokeWidth="1.3" />
          <rect x="10.5" y="16" width="11" height="7.5" rx="3.2" fill="#FFE29E" />
          <circle cx="16" cy="19.8" r="1.4" fill="#C98224" />
        </svg>
      );
    case 'sparkle_custom':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M16 4.5L18.8 12.2L26.5 15L18.8 17.8L16 25.5L13.2 17.8L5.5 15L13.2 12.2L16 4.5Z"
            fill="#F198B0"
            stroke="#DB7894"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="8" r="2" fill="#F5C453" />
        </svg>
      );
  }
};

export const BusBadgeIcon: React.FC<IconProps> = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="2" y="5" width="20" height="13" rx="4" fill="#F5C044" />
    <rect x="4.8" y="7.8" width="6.2" height="5" rx="1.5" fill="#FFFDF7" />
    <rect x="13" y="7.8" width="6.2" height="5" rx="1.5" fill="#FFFDF7" />
    <circle cx="7" cy="18.5" r="2.3" fill="#4E433B" />
    <circle cx="17" cy="18.5" r="2.3" fill="#4E433B" />
  </svg>
);

export const PlumpStarIcon: React.FC<IconProps> = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M12 2.4L14.9 8.3L21.4 9.2L16.7 13.8L17.8 20.3L12 17.2L6.2 20.3L7.3 13.8L2.6 9.2L9.1 8.3L12 2.4Z"
      fill="#F4B93B"
      stroke="#DF9D1E"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const MinimalLockIcon: React.FC<IconProps> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="3" stroke="currentColor" strokeWidth="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SoftCheckCircleIcon: React.FC<IconProps> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="rgba(255,255,255,0.26)" />
    <path
      d="M7.5 12.4L10.6 15.5L16.8 9.2"
      stroke="#FFFFFF"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BoardDoneCheckIcon: React.FC<IconProps> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10.5" fill="#4AA66B" />
    <path
      d="M7.4 12.3L10.5 15.4L16.8 9.1"
      stroke="#FFFFFF"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BackBoardIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3.5" y="4.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
    <rect x="13.5" y="4.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
    <rect x="3.5" y="13.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
    <rect x="13.5" y="13.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
  </svg>
);

export const AudioStoryIcon: React.FC<IconProps> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5 13V11a7 7 0 0 1 14 0v2"
      stroke="#FFFFFF"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <rect x="3.5" y="12.5" width="4" height="6.5" rx="2" fill="#FFFFFF" />
    <rect x="16.5" y="12.5" width="4" height="6.5" rx="2" fill="#FFFFFF" />
  </svg>
);

export const SoftMusicNoteIcon: React.FC<IconProps> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M10 17.5V6.6L19 4.5V15.3"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="7.4" cy="17.8" r="2.8" fill="currentColor" />
    <circle cx="16.4" cy="15.6" r="2.8" fill="currentColor" />
  </svg>
);
