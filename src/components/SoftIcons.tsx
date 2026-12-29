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
          <circle cx="16" cy="16" r="7.2" fill="#F5B841" />
          <circle cx="13.8" cy="13.8" r="2.3" fill="#FFE6A3" opacity="0.78" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect
              key={deg}
              x="14.75"
              y="2.6"
              width="2.5"
              height="4.3"
              rx="1.25"
              fill="#EDA132"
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
            fill="#F4C766"
            stroke="#D69432"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="14.5" r="1.35" fill="#C47434" />
          <circle cx="16" cy="19.5" r="1.35" fill="#C47434" />
        </svg>
      );
    case 'toothbrush_wash':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="17.2" width="24" height="5.2" rx="2.6" fill="#5CBBA9" />
          <rect x="5.5" y="10.6" width="10.5" height="6.6" rx="2.5" fill="#F4FBFA" stroke="#9FD6CC" strokeWidth="1.4" />
          <circle cx="19.2" cy="11.6" r="3" fill="#B7E6F4" />
          <circle cx="24.2" cy="13.6" r="2" fill="#B7E6F4" />
        </svg>
      );
    case 'waterdrop_toilet':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path
            d="M16 4.5C21 10.8 23.8 14.8 23.8 18.6C23.8 23 20.3 26.5 16 26.5C11.7 26.5 8.2 23 8.2 18.6C8.2 14.8 11 10.8 16 4.5Z"
            fill="#6EB8DC"
          />
          <ellipse cx="13.4" cy="18.2" rx="2" ry="3.2" transform="rotate(-18 13.4 18.2)" fill="#CBEBF9" opacity="0.8" />
        </svg>
      );
    case 'porridge_breakfast':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5.5 15H26.5C26.2 21.6 21.8 25.5 16 25.5C10.2 25.5 5.8 21.6 5.5 15Z" fill="#70B28F" />
          <ellipse cx="16" cy="15" rx="10.5" ry="3.4" fill="#FCE5A8" stroke="#5B9877" strokeWidth="1.3" />
          <path d="M20 9.5L24.5 6.5" stroke="#D1945A" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'backpack_shoes':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M12 7.5C12 5.6 13.8 4 16 4C18.2 4 20 5.6 20 7.5" stroke="#C58529" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="7.5" y="7.5" width="17" height="19" rx="6" fill="#F2BA4E" stroke="#CE9025" strokeWidth="1.4" />
          <rect x="10.5" y="16" width="11" height="7.5" rx="3.2" fill="#FFE29E" />
          <circle cx="16" cy="19.8" r="1.4" fill="#C47D20" />
        </svg>
      );
    case 'soap_handwash':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="6.5" y="15.5" width="17" height="10.5" rx="5.2" fill="#F5B6C6" stroke="#D17D94" strokeWidth="1.4" />
          <rect x="9.5" y="18.2" width="11" height="4.8" rx="2.4" fill="#FFD9E3" />
          <circle cx="11.5" cy="10.5" r="3.4" fill="#CBEBF9" stroke="#7EBCE0" strokeWidth="1.2" />
          <circle cx="20.5" cy="9.5" r="4.2" fill="#E3F5FD" stroke="#7EBCE0" strokeWidth="1.2" />
          <circle cx="25" cy="15.2" r="2.2" fill="#CBEBF9" />
        </svg>
      );
    case 'bowl_dinner':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 15.5H27C26.5 22.2 22 26 16 26C10 26 5.5 22.2 5 15.5Z" fill="#EA8D54" stroke="#C56A34" strokeWidth="1.3" />
          <path d="M8.2 15.5C8.7 11.4 12 9.6 16 9.6C20 9.6 23.3 11.4 23.8 15.5H8.2Z" fill="#FFF8EB" stroke="#DFC8A8" strokeWidth="1.2" />
          <path d="M12.5 6.8C12.5 5.4 13.7 5.2 13.7 4" stroke="#E0A46E" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M18.5 6.8C18.5 5.4 19.7 5.2 19.7 4" stroke="#E0A46E" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'cup_rinse':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M8.5 10.5H23.5L21.5 25.5C21.3 26.6 20.4 27.3 19.3 27.3H12.7C11.6 27.3 10.7 26.6 10.5 25.5L8.5 10.5Z" fill="#F8D872" stroke="#C89B2D" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M9.6 15.2C11.8 14 14 16.4 16 15.2C18 14 20.2 16.4 22.4 15.2L21.2 24.8H10.8L9.6 15.2Z" fill="#A9DFF7" opacity="0.82" />
          <circle cx="13.5" cy="7.2" r="1.9" fill="#B7E6F4" />
          <circle cx="18.8" cy="6.2" r="2.4" fill="#CBEBF9" />
        </svg>
      );
  }
};

export const MealNudgeIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5 10.5C5 7.2 8.1 4.5 12 4.5C15.9 4.5 19 7.2 19 10.5C19 13.8 15.9 16.5 12 16.5C10.9 16.5 9.8 16.3 8.9 15.9L5.5 17.5L6.5 14.2C5.6 13.2 5 11.9 5 10.5Z"
      fill="currentColor"
      opacity="0.18"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
    <path d="M9.5 10.5H14.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    <path d="M12 8V13" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

export const BusBadgeIcon: React.FC<IconProps> = ({ size = 20, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2" y="5" width="20" height="13" rx="4" fill="#F4BC3F" />
    <rect x="4.8" y="7.8" width="6.2" height="5" rx="1.5" fill="#FFFDF7" />
    <rect x="13" y="7.8" width="6.2" height="5" rx="1.5" fill="#FFFDF7" />
    <circle cx="7" cy="18.5" r="2.3" fill="#4A3E36" />
    <circle cx="17" cy="18.5" r="2.3" fill="#4A3E36" />
  </svg>
);

export const PlumpStarIcon: React.FC<IconProps> = ({ size = 18, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.4L14.9 8.3L21.4 9.2L16.7 13.8L17.8 20.3L12 17.2L6.2 20.3L7.3 13.8L2.6 9.2L9.1 8.3L12 2.4Z"
      fill="#F3B739"
      stroke="#DB991B"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

export const MinimalLockIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="3" stroke="currentColor" strokeWidth="2" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const SoftCheckCircleIcon: React.FC<IconProps> = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="rgba(255,255,255,0.24)" />
    <path
      d="M7.5 12.4L10.6 15.5L16.8 9.2"
      stroke="#FFFFFF"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BoardDoneCheckIcon: React.FC<IconProps> = ({ size = 22, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10.2" fill="#469F66" />
    <path
      d="M7.5 12.3L10.5 15.3L16.7 9.1"
      stroke="#FFFFFF"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const BackBoardIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3.5" y="4.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
    <rect x="13.5" y="4.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
    <rect x="3.5" y="13.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
    <rect x="13.5" y="13.5" width="7" height="6.5" rx="2" fill="currentColor" opacity="0.85" />
  </svg>
);

export const AudioStoryIcon: React.FC<IconProps> = ({ size = 24, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5 13V11a7 7 0 0 1 14 0v2"
      stroke="#FFFFFF"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <rect x="3.5" y="12.5" width="4" height="6.5" rx="2" fill="#FFFFFF" />
    <rect x="16.5" y="12.5" width="4" height="6.5" rx="2" fill="#FFFFFF" />
  </svg>
);

export const SoftMusicNoteIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M10 17.5V6.6L19 4.5V15.3"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="7.4" cy="17.8" r="2.7" fill="currentColor" />
    <circle cx="16.4" cy="15.6" r="2.7" fill="currentColor" />
  </svg>
);

export const ChevronRightIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M9.5 6.5L15 12L9.5 17.5"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const AlertCircleIcon: React.FC<IconProps> = ({ size = 16, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" />
    <path d="M12 7.5V12.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="12" cy="16.2" r="1.2" fill="currentColor" />
  </svg>
);
