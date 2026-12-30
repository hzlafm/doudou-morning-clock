import React from 'react';
import type { EventIconId } from '../core/types';

interface IconProps {
  size?: number;
  className?: string;
}

/**
 * Kid-legible soft-clay picture icons (40x40 grid, bold outlines >= 1.6px, action-first).
 * Designed so 3-5 year old pre-readers recognize every task at a glance without reading text.
 */
export const SoftEventIcon: React.FC<{ iconId: EventIconId; size?: number }> = ({
  iconId,
  size = 32,
}) => {
  switch (iconId) {
    case 'sun_wake':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Warm morning rays */}
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <rect
              key={deg}
              x="18.4"
              y="2.6"
              width="3.2"
              height="5.2"
              rx="1.6"
              fill="#F09B24"
              transform={`rotate(${deg} 20 18.5)`}
            />
          ))}
          {/* Smiling sun */}
          <circle cx="20" cy="18.5" r="9.4" fill="#F9C546" stroke="#D9831B" strokeWidth="1.8" />
          <circle cx="16.4" cy="14.8" r="2.2" fill="#FFF0B8" opacity="0.82" />
          <path d="M16 17.6C16.5 16.6 17.7 16.6 18.2 17.6" stroke="#8C4B10" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M21.8 17.6C22.3 16.6 23.5 16.6 24 17.6" stroke="#8C4B10" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M17.5 21.1C18.8 22.6 21.2 22.6 22.5 21.1" stroke="#8C4B10" strokeWidth="1.6" strokeLinecap="round" />
          {/* Cozy sunrise quilt horizon */}
          <path
            d="M5.5 31.8C7.8 27.6 13.4 26.2 20 26.2C26.6 26.2 32.2 27.6 34.5 31.8C35.2 33 34.3 34.6 32.9 34.6H7.1C5.7 34.6 4.8 33 5.5 31.8Z"
            fill="#FFF7E4"
            stroke="#DFAA5B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M11 31.2H29" stroke="#F4C982" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'cardigan_dress':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Kid-clear cozy sweater/cardigan with collar, cuffs & buttons */}
          <path
            d="M12.5 6.8L16.2 9.4C18.5 10.9 21.5 10.9 23.8 9.4L27.5 6.8L35.4 14.2L30.8 20L27.8 17.5V33.2C27.8 34.3 26.9 35.2 25.8 35.2H14.2C13.1 35.2 12.2 34.3 12.2 33.2V17.5L9.2 20L4.6 14.2L12.5 6.8Z"
            fill="#F9CE63"
            stroke="#C97F1E"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Collar V-trim & center placket */}
          <path d="M14 7.8L20 13.6L26 7.8" stroke="#D98B24" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 13.6V35" stroke="#D98B24" strokeWidth="1.7" />
          {/* Buttons */}
          <circle cx="20" cy="18.2" r="1.7" fill="#B85C1C" />
          <circle cx="20" cy="24" r="1.7" fill="#B85C1C" />
          <circle cx="20" cy="29.8" r="1.7" fill="#B85C1C" />
          {/* Cute pocket */}
          <rect x="22.8" y="24.2" width="3.4" height="3.6" rx="1.2" fill="#FFF2C2" stroke="#D98B24" strokeWidth="1.2" />
          {/* Sleeve stripes */}
          <path d="M6.4 15.8L10.3 18.8" stroke="#FFF2C2" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M33.6 15.8L29.7 18.8" stroke="#FFF2C2" strokeWidth="2.1" strokeLinecap="round" />
        </svg>
      );

    case 'toothbrush_wash':
    case 'toothbrush_night': {
      const isNight = iconId === 'toothbrush_night';
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Bright smiling tooth (instant recognition for brushing) */}
          <path
            d="M15.6 10.6C12.1 10.6 9.8 13.4 10.3 17.5C10.8 21.8 11.9 28.4 14.5 29.8C16.2 30.7 17.5 28.6 18.4 25.4C18.8 24 21.2 24 21.6 25.4C22.5 28.6 23.8 30.7 25.5 29.8C28.1 28.4 29.2 21.8 29.7 17.5C30.2 13.4 27.9 10.6 24.4 10.6C22.3 10.6 21 11.7 20 11.7C19 11.7 17.7 10.6 15.6 10.6Z"
            fill="#FFFFFF"
            stroke="#59A3B8"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="16.5" cy="17.2" r="1.15" fill="#46687A" />
          <circle cx="23.5" cy="17.2" r="1.15" fill="#46687A" />
          <path d="M17.8 20.2C19 21.5 21 21.5 22.2 20.2" stroke="#46687A" strokeWidth="1.5" strokeLinecap="round" />

          {/* Diagonal toothbrush scrubbing across the tooth */}
          <g transform="rotate(-24 20 26)">
            <rect x="4.5" y="25.8" width="29.5" height="5.4" rx="2.7" fill="#3DB8A4" stroke="#228675" strokeWidth="1.8" />
            {/* Bristles */}
            <rect x="8.2" y="20.4" width="10.4" height="5.6" rx="2" fill="#F2FBFA" stroke="#59A3B8" strokeWidth="1.6" />
            <path d="M11.6 21.2V25.2M15.2 21.2V25.2" stroke="#8AC5D4" strokeWidth="1.3" strokeLinecap="round" />
            {/* Wavy blue toothpaste */}
            <path
              d="M8.6 20.4C9.4 17.6 12.6 17.2 14.6 18.2C16.2 19 17.8 18.4 18.4 20.4H8.6Z"
              fill="#6ECAF0"
              stroke="#3B99C4"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          </g>

          {/* Fresh water bubbles & daytime sparkle OR bedtime crescent */}
          <circle cx="8" cy="11.8" r="2.6" fill="#C9EEFA" stroke="#62B2D4" strokeWidth="1.4" />
          {isNight ? (
            <path
              d="M34.2 11.4C31.4 11.8 29 9.5 29.2 6.6C29.3 5.5 29.8 4.4 30.6 3.7C27.4 4.2 25.3 7.2 25.8 10.4C26.4 13.7 29.6 15.8 32.9 15.1C34.4 14.8 35.6 13.9 36.4 12.7C35.7 12.1 35 11.3 34.2 11.4Z"
              fill="#F7C94D"
              stroke="#C98B1E"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          ) : (
            <path
              d="M32.4 4.6L33.5 7.4L36.3 8.5L33.5 9.6L32.4 12.4L31.3 9.6L28.5 8.5L31.3 7.4L32.4 4.6Z"
              fill="#F7C94D"
              stroke="#D8921E"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
          )}
        </svg>
      );
    }

    case 'waterdrop_toilet':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Unmistakable cute kids' toilet: tank + flush button + seat ring + bowl */}
          {/* Cistern tank */}
          <rect x="8" y="6.2" width="11.2" height="15.2" rx="3.2" fill="#FFFFFF" stroke="#588FB0" strokeWidth="2" />
          {/* Flush button on tank top */}
          <rect x="11.2" y="3.8" width="4.8" height="2.6" rx="1.3" fill="#63B8E2" stroke="#3E8DB8" strokeWidth="1.3" />
          {/* Tank detail line */}
          <path d="M10.5 11.2H16.6" stroke="#B4DCEF" strokeWidth="1.6" strokeLinecap="round" />
          {/* Pedestal base */}
          <path
            d="M12.5 29.5H27.2L29 35.2H10.6L12.5 29.5Z"
            fill="#EDF6FB"
            stroke="#588FB0"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Toilet bowl */}
          <path
            d="M13 20.5H33.5C33.1 27.6 28.4 31.6 22.6 31.6C16.8 31.6 13.3 27.8 13 20.5Z"
            fill="#FFFFFF"
            stroke="#588FB0"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Toilet seat rim & clean blue water oval */}
          <ellipse cx="23.5" cy="20.4" rx="11" ry="3.8" fill="#E4F4FC" stroke="#588FB0" strokeWidth="2" />
          <ellipse cx="23.5" cy="20.4" rx="6.6" ry="1.8" fill="#8CD2F2" />
          {/* Sparkle drops showing clean flush */}
          <circle cx="31.5" cy="10.2" r="2.1" fill="#9EDDF7" stroke="#52A4CC" strokeWidth="1.2" />
          <circle cx="35.2" cy="14" r="1.4" fill="#CBEFFA" />
        </svg>
      );

    case 'porridge_breakfast':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Warm rising steam */}
          <path d="M14.5 9.6C14.5 7.4 16.4 7 16.4 5" stroke="#E5A254" strokeWidth="2" strokeLinecap="round" />
          <path d="M21 8.8C21 6.6 22.9 6.2 22.9 4.2" stroke="#E5A254" strokeWidth="2" strokeLinecap="round" />
          {/* Big clear wooden spoon dipping into bowl */}
          <path d="M24 19L32.8 8.4" stroke="#C57B32" strokeWidth="3.2" strokeLinecap="round" />
          <ellipse cx="33.2" cy="8.2" rx="3.4" ry="2.4" transform="rotate(-42 33.2 8.2)" fill="#E39B4F" stroke="#A66120" strokeWidth="1.5" />
          {/* Breakfast porridge bowl */}
          <path
            d="M5.5 19.6H31.5C30.9 28.4 25.4 33.8 18.5 33.8C11.6 33.8 6.1 28.4 5.5 19.6Z"
            fill="#5DB282"
            stroke="#348258"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <ellipse cx="18.5" cy="19.6" rx="13" ry="4.4" fill="#FFF0BF" stroke="#348258" strokeWidth="1.9" />
          {/* Cute sunny-side egg / breakfast topping inside */}
          <ellipse cx="16.4" cy="19.6" rx="4.4" ry="2.1" fill="#FFFFFF" />
          <circle cx="16.6" cy="19.5" r="1.7" fill="#F5A623" />
          {/* Cute round steamed bun beside the bowl */}
          <path
            d="M25.4 34.4C25.4 29.8 28.4 26.8 31.8 26.8C35.2 26.8 37.8 29.8 37.8 34.4C37.8 35.1 37.2 35.6 36.5 35.6H26.7C26 35.6 25.4 35.1 25.4 34.4Z"
            fill="#FFF7E2"
            stroke="#C99452"
            strokeWidth="1.8"
          />
          <path d="M30.2 29.2L31.8 27.6L33.4 29.2" stroke="#D8A76B" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'backpack_shoes':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Top loop handle */}
          <path d="M12.5 9.2C12.5 6.4 14.8 4.4 17.5 4.4C20.2 4.4 22.5 6.4 22.5 9.2" stroke="#B67118" strokeWidth="2.4" strokeLinecap="round" />
          {/* Yellow school backpack body */}
          <rect x="5.5" y="9" width="24" height="24.5" rx="7.5" fill="#F8C149" stroke="#BD7818" strokeWidth="2" />
          {/* Backpack top flap */}
          <path
            d="M6.2 15.6C6.2 11.8 9.2 9.2 13 9.2H22C25.8 9.2 28.8 11.8 28.8 15.6V17.4C28.8 19.6 27 21.2 24.8 21.2H10.2C8 21.2 6.2 19.6 6.2 17.4V15.6Z"
            fill="#FFE089"
            stroke="#BD7818"
            strokeWidth="1.8"
          />
          {/* Flap clasp */}
          <rect x="15.2" y="18.6" width="4.6" height="4.8" rx="1.6" fill="#E86A48" stroke="#A83E24" strokeWidth="1.4" />
          {/* Cute sneaker paired right in front (clearly shoes + backpack!) */}
          <path
            d="M21.2 27.6C21.2 24.8 23.4 23.4 25.4 23.4H28C29.4 25.8 31.6 27.2 35 27.8C36.8 28.2 37.6 29.6 37.6 31.4V33.6C37.6 34.7 36.7 35.6 35.6 35.6H22.8C21.9 35.6 21.2 34.9 21.2 34V27.6Z"
            fill="#56A9E6"
            stroke="#2B6DA1"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* White sneaker sole & toe cap */}
          <path d="M21.8 32.8H37" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M26.6 27.4H30.2" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'soap_handwash':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Clear bent faucet */}
          <path
            d="M34.5 7.5H23.5C20.5 7.5 18.8 9.2 18.8 12V13.8"
            stroke="#649BB8"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M34.5 7.5H23.5C20.5 7.5 18.8 9.2 18.8 12V13.8"
            stroke="#B9E1F5"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Flowing water stream */}
          <path d="M18.8 15.8V21.5" stroke="#5BC0EB" strokeWidth="3.6" strokeLinecap="round" />
          <path d="M18.8 16.5V21" stroke="#D9F4FF" strokeWidth="1.4" strokeLinecap="round" />
          {/* Two little pink hands rubbing together under water */}
          <path
            d="M6.4 28.4C5.4 26.8 6.4 24.8 8.3 25L15.4 25.8C17.4 26 19 27.6 19 29.6V31.8C19 33.4 17.7 34.6 16.1 34.6H11C8.8 34.6 7.4 33.2 6.4 28.4Z"
            fill="#FBC8B5"
            stroke="#C97E67"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M33.6 28.4C34.6 26.8 33.6 24.8 31.7 25L24.6 25.8C22.6 26 21 27.6 21 29.6V31.8C21 33.4 22.3 34.6 23.9 34.6H29C31.2 34.6 32.6 33.2 33.6 28.4Z"
            fill="#FBC8B5"
            stroke="#C97E67"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          {/* Abundant foamy soap bubbles between hands */}
          <circle cx="15.4" cy="23.6" r="4.2" fill="#FFFFFF" stroke="#6ABAE0" strokeWidth="1.6" />
          <circle cx="24.2" cy="23.6" r="4.2" fill="#FFFFFF" stroke="#6ABAE0" strokeWidth="1.6" />
          <circle cx="19.8" cy="21.4" r="4.8" fill="#F2FBFF" stroke="#6ABAE0" strokeWidth="1.6" />
          <circle cx="11.2" cy="16.4" r="2.2" fill="#D7F2FD" stroke="#6ABAE0" strokeWidth="1.3" />
          <circle cx="28.6" cy="16.6" r="2.5" fill="#D7F2FD" stroke="#6ABAE0" strokeWidth="1.3" />
        </svg>
      );

    case 'bowl_dinner':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Warm rising steam */}
          <path d="M12.2 10.6C12.2 8.4 14 8 14 6" stroke="#DE9654" strokeWidth="1.9" strokeLinecap="round" />
          {/* Fluffy white rice mound */}
          <path
            d="M8.5 20.8C9.2 14.4 13.8 11.4 19.6 11.4C25.4 11.4 30 14.4 30.7 20.8H8.5Z"
            fill="#FFFBF2"
            stroke="#C9B091"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Veggie toppings: broccoli & carrot */}
          <circle cx="15.2" cy="16.4" r="2.6" fill="#5CB668" stroke="#368041" strokeWidth="1.2" />
          <circle cx="23.2" cy="16.8" r="2.2" fill="#F3883F" stroke="#C2591C" strokeWidth="1.2" />
          {/* Clear pair of wooden chopsticks */}
          <path d="M21 15.6L35 6.4" stroke="#8C5123" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M22.8 18.4L36.2 11.6" stroke="#A86531" strokeWidth="2.3" strokeLinecap="round" />
          {/* Warm orange dinner bowl */}
          <path
            d="M5.5 20.4H33.8C33.1 29.2 27.2 34.4 19.6 34.4C12 34.4 6.2 29.2 5.5 20.4Z"
            fill="#EF8C4A"
            stroke="#BD5B22"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Bowl foot & decorative stripe */}
          <path d="M13.5 34.6H25.8" stroke="#BD5B22" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M10.4 25.4H28.8" stroke="#FFD6AE" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'cup_rinse':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Kid's rinse cup with handle on the left */}
          <path
            d="M11 21C7.6 21 6.4 23.2 6.4 25.8C6.4 28.4 7.8 30.2 11.6 30.2"
            stroke="#C78E1D"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M10.2 16.5H26.4L24.4 33.4C24.2 34.7 23.1 35.6 21.8 35.6H14.8C13.5 35.6 12.4 34.7 12.2 33.4L10.2 16.5Z"
            fill="#F9D966"
            stroke="#C78E1D"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Swishing blue water inside cup */}
          <path
            d="M11.6 22.8C14.2 21.2 16.8 24.4 19.2 22.8C21.2 21.5 23.2 23.2 25 22.6L23.8 33.6H12.8L11.6 22.8Z"
            fill="#88D4F5"
            opacity="0.9"
          />
          {/* Sparkling rinsed tooth + water swoosh above-right (clearly rinsing mouth, not drinking) */}
          <path
            d="M25.6 6.2C23.5 6.2 22.2 7.8 22.5 10.2C22.8 12.8 23.5 16.4 25.1 17.2C26.1 17.7 26.8 16.4 27.3 14.6C27.5 13.8 28.7 13.8 28.9 14.6C29.4 16.4 30.1 17.7 31.1 17.2C32.7 16.4 33.4 12.8 33.7 10.2C34 7.8 32.7 6.2 30.6 6.2C29.4 6.2 28.7 6.9 28.1 6.9C27.5 6.9 26.8 6.2 25.6 6.2Z"
            fill="#FFFFFF"
            stroke="#4C9EC2"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M20.2 12.4C21.2 7.6 25.6 4 30.8 4.6"
            stroke="#59BBE8"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="34.8" cy="17.2" r="2.2" fill="#9CE0FA" stroke="#4C9EC2" strokeWidth="1.2" />
          <circle cx="15.8" cy="11.2" r="2" fill="#C4ECFC" stroke="#59BBE8" strokeWidth="1.2" />
        </svg>
      );

    case 'footbath_tub':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Rising warm steam */}
          <path d="M9.5 11.4C9.5 9.2 11.2 8.8 11.2 6.8" stroke="#E5A254" strokeWidth="1.9" strokeLinecap="round" />
          <path d="M30.5 11.4C30.5 9.2 32.2 8.8 32.2 6.8" stroke="#E5A254" strokeWidth="1.9" strokeLinecap="round" />
          {/* Two unmistakable chubby little feet dipping into warm tub */}
          {/* Left foot + toes */}
          <path
            d="M12.2 10.8C12.2 8.8 14 7.4 16 7.8C17.8 8.2 18.4 10.4 18.4 13.4V20.5H12.2V10.8Z"
            fill="#FBC8B2"
            stroke="#C4785E"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="13.2" cy="7.2" r="1.4" fill="#FBC8B2" stroke="#C4785E" strokeWidth="1.2" />
          <circle cx="15.6" cy="6.4" r="1.5" fill="#FBC8B2" stroke="#C4785E" strokeWidth="1.2" />
          <circle cx="17.8" cy="7.4" r="1.2" fill="#FBC8B2" stroke="#C4785E" strokeWidth="1.2" />
          {/* Right foot + toes */}
          <path
            d="M27.8 10.8C27.8 8.8 26 7.4 24 7.8C22.2 8.2 21.6 10.4 21.6 13.4V20.5H27.8V10.8Z"
            fill="#FBC8B2"
            stroke="#C4785E"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="26.8" cy="7.2" r="1.4" fill="#FBC8B2" stroke="#C4785E" strokeWidth="1.2" />
          <circle cx="24.4" cy="6.4" r="1.5" fill="#FBC8B2" stroke="#C4785E" strokeWidth="1.2" />
          <circle cx="22.2" cy="7.4" r="1.2" fill="#FBC8B2" stroke="#C4785E" strokeWidth="1.2" />

          {/* Wooden footbath bucket with warm water */}
          <path
            d="M6.4 19.6H33.6L31.2 33.4C30.9 34.7 29.8 35.6 28.4 35.6H11.6C10.2 35.6 9.1 34.7 8.8 33.4L6.4 19.6Z"
            fill="#DC9F62"
            stroke="#9C602A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Water oval */}
          <ellipse cx="20" cy="19.6" rx="13.6" ry="3.6" fill="#A6E0FA" stroke="#9C602A" strokeWidth="1.8" />
          {/* Bucket hoops */}
          <path d="M7.8 26.2H32.2" stroke="#9C602A" strokeWidth="2.1" />
          <path d="M8.8 31H31.2" stroke="#B6763A" strokeWidth="1.7" />
        </svg>
      );

    case 'bubbles_bum':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Gentle cute rear-view bunny tail sitting in a warm soapy sitz basin (zero nudity, instant kid recognition!) */}
          {/* Warm pink wash basin */}
          <path
            d="M5.5 22.8H34.5C33.8 30.8 28.2 35.4 20 35.4C11.8 35.4 6.2 30.8 5.5 22.8Z"
            fill="#F4B2A2"
            stroke="#C47360"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Soft bunny back & fluffy round pom-pom tail peeking over bubbles */}
          <path
            d="M12.2 22.6C12.2 15.8 15.6 11.4 20 11.4C24.4 11.4 27.8 15.8 27.8 22.6H12.2Z"
            fill="#FCE8DC"
            stroke="#C7907A"
            strokeWidth="1.9"
          />
          {/* Bunny ears peeking up softly */}
          <ellipse cx="16.5" cy="8.4" rx="2.3" ry="4.4" transform="rotate(-12 16.5 8.4)" fill="#FCE8DC" stroke="#C7907A" strokeWidth="1.7" />
          <ellipse cx="23.5" cy="8.4" rx="2.3" ry="4.4" transform="rotate(12 23.5 8.4)" fill="#FCE8DC" stroke="#C7907A" strokeWidth="1.7" />
          {/* Big fluffy white bunny tail */}
          <circle cx="20" cy="19.6" r="4.6" fill="#FFFFFF" stroke="#C7907A" strokeWidth="1.7" />
          {/* Cloud bubbles around the basin rim */}
          <circle cx="10.8" cy="21.4" r="4.1" fill="#F2FBFF" stroke="#6BB6DB" strokeWidth="1.6" />
          <circle cx="29.2" cy="21.4" r="4.1" fill="#F2FBFF" stroke="#6BB6DB" strokeWidth="1.6" />
          <circle cx="15.8" cy="23.2" r="3.4" fill="#FFFFFF" stroke="#6BB6DB" strokeWidth="1.5" />
          <circle cx="24.2" cy="23.2" r="3.4" fill="#FFFFFF" stroke="#6BB6DB" strokeWidth="1.5" />
          {/* Clean water droplets */}
          <circle cx="7.4" cy="13.2" r="2" fill="#BBE8FA" stroke="#6BB6DB" strokeWidth="1.2" />
          <circle cx="32.8" cy="12.6" r="2.3" fill="#BBE8FA" stroke="#6BB6DB" strokeWidth="1.2" />
        </svg>
      );

    case 'bathtub_duck':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Shower head with gentle water lines on top-left */}
          <path d="M7.5 19V7.5C7.5 5.8 9 4.8 11 4.8H13.8" stroke="#7A9CB2" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M12.2 6.6L16.4 4.8L17.4 8.6L13.2 9.4Z" fill="#B5D8EC" stroke="#658BA3" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M15.8 10.6L17.6 13.6M13.2 11.4L14.4 14.4" stroke="#64C0EB" strokeWidth="1.7" strokeLinecap="round" />

          {/* Big bright yellow rubber ducky */}
          <ellipse cx="26.2" cy="18.6" rx="5.4" ry="3.8" fill="#FAD044" stroke="#C78C14" strokeWidth="1.7" />
          <circle cx="29" cy="13.8" r="3.6" fill="#FAD044" stroke="#C78C14" strokeWidth="1.7" />
          <path d="M32.4 13.6L35.8 14.4L32.4 15.8Z" fill="#F07B32" stroke="#BC5216" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="29.8" cy="13.2" r="0.95" fill="#3B2B22" />

          {/* Bubbles in tub */}
          <circle cx="13.2" cy="18.4" r="3.8" fill="#EFFAFF" stroke="#72BBE0" strokeWidth="1.5" />
          <circle cx="18.6" cy="17.8" r="4.3" fill="#FFFFFF" stroke="#72BBE0" strokeWidth="1.5" />

          {/* Classic bathtub body & feet */}
          <path d="M11 33.2L9.8 36.2M29 33.2L30.2 36.2" stroke="#9D8873" strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M5.6 21.2H34.4C33.8 29.6 28.6 34 20 34C11.4 34 6.2 29.6 5.6 21.2Z"
            fill="#FFFBF4"
            stroke="#9D8873"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="4.2" y="19.2" width="31.6" height="3.8" rx="1.9" fill="#F3E7D7" stroke="#9D8873" strokeWidth="1.8" />
        </svg>
      );

    case 'shampoo_bath':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Happy eyes-closed head covered in big fluffy shampoo foam (instant contrast vs bathtub!) */}
          {/* Warm rosy kid face */}
          <circle cx="20" cy="25.2" r="10.2" fill="#FDE0C8" stroke="#C58B65" strokeWidth="2" />
          {/* Closed happy eyes (so shampoo doesn't get in eyes!) */}
          <path d="M14.2 24.4C15 26 16.8 26 17.6 24.4" stroke="#6E4A35" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M22.4 24.4C23.2 26 25 26 25.8 24.4" stroke="#6E4A35" strokeWidth="1.8" strokeLinecap="round" />
          {/* Rosy cheeks & smile */}
          <circle cx="13.4" cy="27.4" r="1.7" fill="#F7A1A8" opacity="0.72" />
          <circle cx="26.6" cy="27.4" r="1.7" fill="#F7A1A8" opacity="0.72" />
          <path d="M17.8 29.2C19.2 30.8 20.8 30.8 22.2 29.2" stroke="#6E4A35" strokeWidth="1.7" strokeLinecap="round" />

          {/* Big puffy white shampoo bubble crown on top of head */}
          <circle cx="12.5" cy="15.8" r="5" fill="#FFFFFF" stroke="#5EAED4" strokeWidth="1.8" />
          <circle cx="27.5" cy="15.8" r="5" fill="#FFFFFF" stroke="#5EAED4" strokeWidth="1.8" />
          <circle cx="20" cy="12.2" r="6.6" fill="#F7FDFF" stroke="#5EAED4" strokeWidth="1.8" />
          <circle cx="16.4" cy="16.4" r="4.6" fill="#FFFFFF" />
          <circle cx="23.6" cy="16.4" r="4.6" fill="#FFFFFF" />

          {/* Floating soap bubbles & sparkle */}
          <circle cx="6.2" cy="9.4" r="2.3" fill="#D5F1FD" stroke="#5EAED4" strokeWidth="1.3" />
          <circle cx="34.2" cy="9.2" r="2.6" fill="#D5F1FD" stroke="#5EAED4" strokeWidth="1.3" />
          <path
            d="M32 3.8L32.8 5.8L34.8 6.6L32.8 7.4L32 9.4L31.2 7.4L29.2 6.6L31.2 5.8L32 3.8Z"
            fill="#F8C84A"
          />
        </svg>
      );

    case 'hair_dryer':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Pink hair dryer barrel + nozzle + handle */}
          <rect x="4.5" y="9.8" width="16.5" height="11.4" rx="5.7" fill="#F49FB6" stroke="#BA5F79" strokeWidth="2" />
          <circle cx="10" cy="15.5" r="2.6" fill="#FFD9E4" stroke="#BA5F79" strokeWidth="1.4" />
          <path
            d="M20.6 11.6L26.2 10.2V20.8L20.6 19.4V11.6Z"
            fill="#FFD4E0"
            stroke="#BA5F79"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M10.4 21.2H16L14.4 33.4C14.2 34.6 13.2 35.4 12 35.4H11.2C10 35.4 9.2 34.4 9.4 33.2L10.4 21.2Z"
            fill="#F49FB6"
            stroke="#BA5F79"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Warm air waves blowing hair */}
          <path d="M28.2 12.2C30.4 11 31.8 13.2 34.2 11.8" stroke="#F5A63B" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M28.2 16.2C30.8 15 32.2 17.2 35 16" stroke="#62BEEB" strokeWidth="2.1" strokeLinecap="round" />
          <path d="M28.2 20.2C30.4 19.2 31.8 21.2 34.2 20" stroke="#F5A63B" strokeWidth="2.1" strokeLinecap="round" />
          {/* Flowing locks of hair being dried */}
          <path
            d="M24.2 26.2C27.2 23.6 31.8 24.4 35.4 22.8C34.2 26.6 31.2 28.8 27.6 29.4C30.4 29.8 33.4 29.4 36 28C34.2 32.2 29.6 34.2 24.4 33.4"
            fill="#B77D4E"
            stroke="#7B4B27"
            strokeWidth="1.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'lotion_jar':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Cozy starry pajama top on the left */}
          <path
            d="M9.5 7.5L13 9.4C14.6 10.3 16.4 10.3 18 9.4L21.5 7.5L26.8 12.6L23.4 16.6L21.4 15V29.8C21.4 30.8 20.6 31.6 19.6 31.6H11.4C10.4 31.6 9.6 30.8 9.6 29.8V15L7.6 16.6L4.2 12.6L9.5 7.5Z"
            fill="#B8C8F8"
            stroke="#5D72BA"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          {/* Little gold star on pajamas */}
          <path
            d="M15.4 14.8L16.3 17L18.6 17.4L16.9 19L17.3 21.3L15.4 20.1L13.5 21.3L13.9 19L12.2 17.4L14.5 17L15.4 14.8Z"
            fill="#FCE072"
            stroke="#C9921F"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
          {/* Open creamy lotion jar in bottom-right */}
          {/* Fluffy white cream swirl on top */}
          <path
            d="M21.6 22.8C21.6 18.8 25.4 17.2 27.6 14.8C28.4 17 33.4 18.4 33.4 22.8H21.6Z"
            fill="#FFFFFF"
            stroke="#CE8F78"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <rect x="19.8" y="22.4" width="15.8" height="12.6" rx="4.4" fill="#FDE1CA" stroke="#C5815B" strokeWidth="1.9" />
          <path
            d="M27.7 31.6C27.7 31.6 24.4 29.4 24.4 27.4C24.4 26.3 25.2 25.6 26.1 25.6C26.8 25.6 27.4 26 27.7 26.6C28 26 28.6 25.6 29.3 25.6C30.2 25.6 31 26.3 31 27.4C31 29.4 27.7 31.6 27.7 31.6Z"
            fill="#EC7896"
          />
        </svg>
      );

    case 'storybook_night':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Colorful hardcover backing */}
          <path
            d="M4.2 13.8C9.2 12.2 15.2 12.8 20 15.8C24.8 12.8 30.8 12.2 35.8 13.8V32.4C30.8 30.8 24.8 31.6 20 34.4C15.2 31.6 9.2 30.8 4.2 32.4V13.8Z"
            fill="#8D7BD1"
            stroke="#584699"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Open warm cream pages */}
          <path
            d="M6.4 11.4C11 10.2 16 11 20 14C24 11 29 10.2 33.6 11.4V29.6C29 28.4 24 29.2 20 32C16 29.2 11 28.4 6.4 29.6V11.4Z"
            fill="#FFF9EB"
            stroke="#B68449"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M20 14V32" stroke="#B68449" strokeWidth="1.8" />
          {/* Moon illustration on left page */}
          <path
            d="M15.4 17.4C13.1 17.6 11.4 19.6 11.6 22C11.8 24.3 13.9 26 16.2 25.6C14.7 24.6 13.9 22.8 14.2 20.8C14.3 19.5 14.8 18.3 15.4 17.4Z"
            fill="#F5BC38"
            stroke="#C98A1A"
            strokeWidth="1.2"
          />
          {/* Little storybook star & lines on right page */}
          <path
            d="M27.2 15.6L28.1 17.8L30.4 18.2L28.7 19.8L29.1 22.1L27.2 20.9L25.3 22.1L25.7 19.8L24 18.2L26.3 17.8L27.2 15.6Z"
            fill="#F5BC38"
          />
          <path d="M23.5 25.2H30.2" stroke="#C7A67D" strokeWidth="1.8" strokeLinecap="round" />
          {/* Gentle storytelling music/voice notes floating above */}
          <path d="M16.5 8.8V4.8L22.5 3.6V7.6" stroke="#7E6CC7" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="15.2" cy="9.2" r="1.7" fill="#7E6CC7" />
          <circle cx="21.2" cy="8" r="1.7" fill="#7E6CC7" />
        </svg>
      );

    case 'plush_bear_play':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Cute teddy bear doll tucked into a cozy quilt */}
          <circle cx="12.2" cy="10.2" r="4.2" fill="#D5955D" stroke="#965B2B" strokeWidth="1.8" />
          <circle cx="27.8" cy="10.2" r="4.2" fill="#D5955D" stroke="#965B2B" strokeWidth="1.8" />
          <circle cx="12.2" cy="10.2" r="1.9" fill="#F8D8B8" />
          <circle cx="27.8" cy="10.2" r="1.9" fill="#F8D8B8" />
          {/* Bear head */}
          <circle cx="20" cy="16.4" r="8.2" fill="#E6AB74" stroke="#965B2B" strokeWidth="1.9" />
          <ellipse cx="20" cy="18.6" rx="3.5" ry="2.6" fill="#FFF0DC" />
          <circle cx="20" cy="17.6" r="1.25" fill="#6B3F1E" />
          <circle cx="16.6" cy="15.2" r="1.2" fill="#462B19" />
          <circle cx="23.4" cy="15.2" r="1.2" fill="#462B19" />
          {/* Cozy quilted blanket & bear paws resting on top */}
          <rect x="6.5" y="23.4" width="27" height="12.2" rx="4.4" fill="#9ED1F0" stroke="#538EB5" strokeWidth="2" />
          <circle cx="12.8" cy="24.2" r="3.2" fill="#E6AB74" stroke="#965B2B" strokeWidth="1.7" />
          <circle cx="27.2" cy="24.2" r="3.2" fill="#E6AB74" stroke="#965B2B" strokeWidth="1.7" />
          {/* Star pattern on blanket */}
          <path
            d="M20 26.2L21 28.4L23.4 28.9L21.7 30.6L22.1 33L20 31.8L17.9 33L18.3 30.6L16.6 28.9L19 28.4L20 26.2Z"
            fill="#FFE27A"
            stroke="#C79628"
            strokeWidth="0.9"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'moon_sleep':
      return (
        <svg width={size} height={size} viewBox="0 0 40 40" fill="none" aria-hidden="true">
          {/* Warm golden crescent moon */}
          <path
            d="M26.2 24.4C19.8 25.2 14.2 20.4 13.8 14.2C13.6 10.8 14.8 7.8 16.8 5.6C10.4 6.6 5.8 12.2 6.2 18.8C6.6 26.2 12.8 32 20.4 31.8C25.8 31.6 30.4 28.2 32 23.4C30.2 24.1 28.2 24.2 26.2 24.4Z"
            fill="#F9CE54"
            stroke="#C78A19"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Twinkling star */}
          <path
            d="M26.4 7.8L27.7 10.8L30.8 11.4L28.5 13.6L29.1 16.8L26.4 15.2L23.7 16.8L24.3 13.6L22 11.4L25.1 10.8L26.4 7.8Z"
            fill="#FDE58E"
            stroke="#C78A19"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          {/* Cozy night cloud cushion under moon */}
          <path
            d="M15.6 35.4H31.8C34 35.4 35.6 33.8 35.6 31.8C35.6 30 34.2 28.5 32.4 28.4C31.8 25.8 29.5 24 26.8 24C24.2 24 22 25.6 21.3 28C19.4 27.6 17.6 28.8 17.2 30.6C15.4 30.8 14 32 14 33.4C14 34.6 14.7 35.4 15.6 35.4Z"
            fill="#F1F4FF"
            stroke="#8795C9"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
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

export const QuickDoneActionCheckIcon: React.FC<IconProps & { armed?: boolean }> = ({
  size = 24,
  className,
  armed = false,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="10"
      fill={armed ? 'rgba(255,255,255,0.26)' : 'currentColor'}
      opacity={armed ? 1 : 0.14}
    />
    <path
      d="M7.2 12.4L10.5 15.7L17.2 9"
      stroke={armed ? '#FFFFFF' : 'currentColor'}
      strokeWidth="2.8"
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
