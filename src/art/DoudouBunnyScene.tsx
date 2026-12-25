import React from 'react';
import type { SceneId } from '../core/types';

export type VisualStyleMode = 'plush_dollhouse' | 'storybook_watercolor' | 'flat_cutout';

export type SpecialSceneMode =
  | 'wake_ready'
  | 'board_waiting'
  | 'bus_depart_ontime'
  | 'home_rest_late'
  | 'daytime_school_dormant'
  | 'afternoon_story'
  | 'night_sleep';

interface DoudouBunnySceneProps {
  visualStyle: VisualStyleMode;
  sceneId?: SceneId;
  stageIndex?: number; // 0, 1, 2
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
}

const MINKY_DOTS: Array<[number, number]> = [
  [-32, -46], [-11, -50], [11, -50], [32, -46],
  [-42, -26], [-21, -28], [0, -29], [21, -28], [42, -26],
  [-38, -6], [-18, -6], [18, -6], [38, -6],
  [-48, 16], [-26, 16], [0, 16], [26, 16], [48, 16],
  [-52, 38], [-30, 38], [-8, 38], [14, 38], [36, 38], [52, 38],
  [-46, 60], [-24, 60], [-2, 60], [44, 60],
  [-34, 80], [-12, 80], [12, 80], [34, 80],
];

interface BunnyRigProps {
  styleMode: VisualStyleMode;
  x?: number;
  y?: number;
  scale?: number;
  eyesClosed?: boolean;
  happyEyes?: boolean;
  armPose?: 'rest' | 'rub_eyes' | 'hold_pants' | 'pull_shirt' | 'brush_teeth' | 'wash_face' | 'hold_book' | 'wash_hands' | 'eat_spoon' | 'wipe_mouth' | 'wave_high' | 'put_shoes';
  wearingPants?: boolean;
  wearingShirt?: boolean;
  wearingBib?: boolean;
  wearingBackpack?: boolean;
  wearingShoes?: boolean;
  foamAtMouth?: boolean;
  hideLegs?: boolean;
}

const DoudouBunnyRig: React.FC<BunnyRigProps> = ({
  styleMode,
  x = 200,
  y = 215,
  scale = 1,
  eyesClosed = false,
  happyEyes = false,
  armPose = 'rest',
  wearingPants = false,
  wearingShirt = false,
  wearingBib = false,
  wearingBackpack = false,
  wearingShoes = false,
  foamAtMouth = false,
  hideLegs = false,
}) => {
  const isWatercolor = styleMode === 'storybook_watercolor';
  const isFlat = styleMode === 'flat_cutout';

  const bodyFill = isFlat ? '#F7BAC9' : 'url(#bunnyPlushBody)';
  const outlineStroke = isWatercolor ? '#9E6E79' : isFlat ? '#E48FA4' : '#E7A0B3';
  const outlineWidth = isWatercolor ? 2.2 : isFlat ? 2.5 : 1.2;

  const renderStripedArm = (side: 'left' | 'right', angle: number, ax: number, ay: number) => {
    const dir = side === 'left' ? -1 : 1;
    const clipId = `armClip_${side}_${ax}_${ay}_${angle}`;
    return (
      <g transform={`translate(${ax}, ${ay}) rotate(${angle})`}>
        <defs>
          <clipPath id={clipId}>
            <rect x={side === 'left' ? -56 : -6} y={-15} width={62} height={30} rx={15} />
          </clipPath>
        </defs>
        <rect
          x={side === 'left' ? -56 : -6}
          y={-15}
          width={62}
          height={30}
          rx={15}
          fill="#FFF9FA"
          stroke={outlineStroke}
          strokeWidth={outlineWidth}
        />
        <g clipPath={`url(#${clipId})`}>
          {[-48, -32, -16, 0, 16, 32, 44].map((sx) => (
            <rect
              key={sx}
              x={sx}
              y={-18}
              width={8}
              height={36}
              fill="#F5B2C1"
              opacity={isWatercolor ? 0.78 : 0.92}
            />
          ))}
        </g>
        {dir === -1 ? null : null}
      </g>
    );
  };

  let leftArmAngle = 14;
  let rightArmAngle = -14;
  let leftArmPos: [number, number] = [-58, 12];
  let rightArmPos: [number, number] = [58, 12];

  if (armPose === 'rub_eyes') {
    leftArmPos = [-44, -6];
    leftArmAngle = 42;
    rightArmPos = [56, 16];
    rightArmAngle = -10;
  } else if (armPose === 'hold_pants') {
    leftArmPos = [-48, 32];
    leftArmAngle = -28;
    rightArmPos = [48, 32];
    rightArmAngle = 28;
  } else if (armPose === 'pull_shirt') {
    leftArmPos = [-52, 4];
    leftArmAngle = 24;
    rightArmPos = [52, 4];
    rightArmAngle = -24;
  } else if (armPose === 'brush_teeth') {
    leftArmPos = [-56, 18];
    leftArmAngle = -12;
    rightArmPos = [44, -2];
    rightArmAngle = -36;
  } else if (armPose === 'wash_face' || armPose === 'wipe_mouth') {
    leftArmPos = [-44, 0];
    leftArmAngle = 32;
    rightArmPos = [44, 0];
    rightArmAngle = -32;
  } else if (armPose === 'hold_book' || armPose === 'wash_hands') {
    leftArmPos = [-44, 24];
    leftArmAngle = -22;
    rightArmPos = [44, 24];
    rightArmAngle = 22;
  } else if (armPose === 'eat_spoon') {
    leftArmPos = [-54, 20];
    leftArmAngle = -15;
    rightArmPos = [46, 6];
    rightArmAngle = -28;
  } else if (armPose === 'wave_high') {
    leftArmPos = [-56, 16];
    leftArmAngle = -14;
    rightArmPos = [50, -8];
    rightArmAngle = -45;
  } else if (armPose === 'put_shoes') {
    leftArmPos = [-46, 38];
    leftArmAngle = -38;
    rightArmPos = [46, 38];
    rightArmAngle = 38;
  }

  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`} className="doudou-bunny-breathe">
      {/* Side sensory ribbon tags & yellow hollow star teether charm (exact match to photo!) */}
      <rect x={-76} y={56} width={22} height={13} rx={5} transform="rotate(-24 -65 62)" fill="#F9D56E" stroke={outlineStroke} strokeWidth={1} />
      <rect x={56} y={32} width={20} height={13} rx={5} fill="#88C9D8" stroke={outlineStroke} strokeWidth={1} />
      <g transform="translate(52, 62)">
        <rect x={-2} y={-4} width={28} height={13} rx={5} transform="rotate(30)" fill="#C6AEDB" stroke={outlineStroke} strokeWidth={1} />
        <g transform="translate(32, 22)">
          <path
            d="M0,-22 L6.5,-7.5 L22,-5.5 L10.5,5.5 L13.5,21 L0,13.5 L-13.5,21 L-10.5,5.5 L-22,-5.5 L-6.5,-7.5 Z"
            fill="#F6D03A"
            stroke="#DFB31E"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
          <circle cx={0} cy={1} r={7.5} fill="#FFF7EB" stroke="#DFB31E" strokeWidth={1.3} />
        </g>
      </g>

      {/* Knotted floppy two-tone fabric legs (exact match to photo!) */}
      {!hideLegs && (
        <g>
          {/* Left knotted foot */}
          <g transform="translate(-34, 92) rotate(12)">
            <ellipse cx={0} cy={4} rx={11} ry={8} fill="#EC9BB0" stroke={outlineStroke} strokeWidth={outlineWidth} />
            <path d="M-7,-1 Q0,5 7,-1" stroke="#D87E96" strokeWidth={2} fill="none" />
            <path
              d="M-6,10 C-18,28 -22,52 -10,58 C0,62 11,44 6,10 Z"
              fill="#F7BAC9"
              stroke={outlineStroke}
              strokeWidth={outlineWidth}
            />
            <path d="M0,12 C4,30 6,47 0,54 C5,52 9,36 5,12 Z" fill="#FFF9FB" opacity={0.9} />
            {wearingShoes && (
              <ellipse cx={-6} cy={52} rx={16} ry={11} fill="#F39C6B" stroke="#C97445" strokeWidth={1.8} />
            )}
          </g>
          {/* Right knotted foot */}
          <g transform="translate(34, 92) rotate(-12)">
            <ellipse cx={0} cy={4} rx={11} ry={8} fill="#EC9BB0" stroke={outlineStroke} strokeWidth={outlineWidth} />
            <path d="M-7,-1 Q0,5 7,-1" stroke="#D87E96" strokeWidth={2} fill="none" />
            <path
              d="M-6,10 C-11,44 0,62 10,58 C22,52 18,28 6,10 Z"
              fill="#F7BAC9"
              stroke={outlineStroke}
              strokeWidth={outlineWidth}
            />
            <path d="M-5,12 C-9,36 -5,52 0,54 C-6,47 -4,30 0,12 Z" fill="#FFF9FB" opacity={0.9} />
            {wearingShoes && (
              <ellipse cx={6} cy={52} rx={16} ry={11} fill="#F39C6B" stroke="#C97445" strokeWidth={1.8} />
            )}
          </g>
        </g>
      )}

      {/* Wide rounded folded white-lined pink ears */}
      <g transform="translate(0, -76)">
        {/* Left ear */}
        <path
          d="M-4,12 C-14,-8 -58,-16 -64,-52 C-69,-80 -36,-96 -12,-78 C2,-68 2,-22 -4,12 Z"
          fill="#F6B4C4"
          stroke={outlineStroke}
          strokeWidth={outlineWidth}
        />
        <path
          d="M-7,2 C-16,-14 -50,-22 -55,-50 C-58,-71 -33,-84 -15,-70 C-4,-61 -3,-24 -7,2 Z"
          fill="#FFFDFD"
        />
        <path d="M-5,10 C-9,-12 -12,-36 -6,-56" stroke="#EA8CA5" strokeWidth={3} strokeLinecap="round" fill="none" />

        {/* Right ear */}
        <path
          d="M4,12 C14,-8 58,-16 64,-52 C69,-80 36,-96 12,-78 C-2,-68 -2,-22 4,12 Z"
          fill="#F6B4C4"
          stroke={outlineStroke}
          strokeWidth={outlineWidth}
        />
        <path
          d="M7,2 C16,-14 50,-22 55,-50 C58,-71 33,-84 15,-70 C4,-61 3,-24 7,2 Z"
          fill="#FFFDFD"
        />
        <path d="M5,10 C9,-12 12,-36 6,-56" stroke="#EA8CA5" strokeWidth={3} strokeLinecap="round" fill="none" />
      </g>

      {/* Backpack straps behind body if wearingBackpack */}
      {wearingBackpack && (
        <ellipse cx={0} cy={28} rx={76} ry={58} fill="#F4B95F" stroke="#C98F39" strokeWidth={2} />
      )}

      {/* Chubby Peanut / Gourd One-Piece Sakura-Pink Plush Body */}
      <path
        d="M0,-76 C44,-76 64,-48 56,-14 C53,0 72,22 70,54 C68,86 42,102 0,102 C-42,102 -68,86 -70,54 C-72,22 -53,0 -56,-14 C-64,-48 -44,-76 0,-76 Z"
        fill={bodyFill}
        stroke={outlineStroke}
        strokeWidth={outlineWidth}
      />

      {/* Signature 3D Raised Minky Plush Dots */}
      <g opacity={isFlat ? 0.55 : isWatercolor ? 0.65 : 0.95}>
        {MINKY_DOTS.map(([dx, dy], idx) => (
          <g key={idx} transform={`translate(${dx}, ${dy})`}>
            {!isFlat && <circle cx={1.2} cy={1.8} r={6.2} fill="#E296AA" opacity={0.48} />}
            <circle cx={0} cy={0} r={5.8} fill={isFlat ? '#FFD4DF' : 'url(#minkyBumpGrad)'} />
          </g>
        ))}
      </g>

      {/* Signature Embroidered Magenta Crescent Moon on Lower-Right Tummy */}
      <path
        d="M28,46 A14,14 0 1,1 14,66 A10.5,10.5 0 1,0 28,46 Z"
        fill="#E84E93"
        stroke="#C93879"
        strokeWidth={1}
      />

      {/* Optional Outfit Overlays for Dressing Stages */}
      {wearingPants && (
        <path
          d="M-67,52 C-40,46 40,46 67,52 C66,84 42,102 4,102 L0,86 L-4,102 C-42,102 -66,84 -67,52 Z"
          fill="#8EC5E8"
          stroke="#639EC4"
          strokeWidth={1.8}
        />
      )}
      {wearingShirt && (
        <g>
          <path
            d="M-58,-2 C-34,6 34,6 58,-2 C68,20 70,44 68,57 C36,63 -36,63 -68,57 C-70,44 -68,20 -58,-2 Z"
            fill="#FFF3C4"
            stroke="#DFC478"
            strokeWidth={1.8}
          />
          <circle cx={0} cy={18} r={3.2} fill="#E59866" />
          <circle cx={0} cy={34} r={3.2} fill="#E59866" />
          <circle cx={0} cy={50} r={3.2} fill="#E59866" />
        </g>
      )}
      {wearingBib && (
        <path
          d="M-34,-2 C-16,4 16,4 34,-2 C38,24 24,42 0,42 C-24,42 -38,24 -34,-2 Z"
          fill="#FFF8D6"
          stroke="#E5C568"
          strokeWidth={1.8}
        />
      )}
      {wearingBackpack && (
        <g>
          <path d="M-44,-2 C-38,26 -38,50 -46,66" stroke="#D89232" strokeWidth={7} strokeLinecap="round" fill="none" />
          <path d="M44,-2 C38,26 38,50 46,66" stroke="#D89232" strokeWidth={7} strokeLinecap="round" fill="none" />
          {/* Little cyan water bottle strapped across tummy */}
          <rect x={28} y={32} width={22} height={34} rx={8} fill="#72C6D5" stroke="#4B9DAD" strokeWidth={1.6} />
          <rect x={33} y={26} width={12} height={7} rx={3} fill="#F39C6B" />
        </g>
      )}

      {/* Embroidered Minimalist Face: 2 dark-grey dot eyes + white round snout patch + pink Y nose */}
      <g transform="translate(0, -24)">
        {eyesClosed ? (
          <>
            <path d="M-31,1 Q-25,6 -19,1" stroke="#4A4852" strokeWidth={3.2} strokeLinecap="round" fill="none" />
            <path d="M19,1 Q25,6 31,1" stroke="#4A4852" strokeWidth={3.2} strokeLinecap="round" fill="none" />
          </>
        ) : happyEyes ? (
          <>
            <path d="M-31,3 Q-25,-5 -19,3" stroke="#4A4852" strokeWidth={3.2} strokeLinecap="round" fill="none" />
            <path d="M19,3 Q25,-5 31,3" stroke="#4A4852" strokeWidth={3.2} strokeLinecap="round" fill="none" />
          </>
        ) : (
          <>
            <circle cx={-25} cy={0} r={6.2} fill="#4B4952" />
            <circle cx={-26.8} cy={-1.8} r={1.6} fill="#FFFFFF" opacity={0.75} />
            <circle cx={25} cy={0} r={6.2} fill="#4B4952" />
            <circle cx={23.2} cy={-1.8} r={1.6} fill="#FFFFFF" opacity={0.75} />
          </>
        )}

        {/* White circular muzzle patch with faint lavender stitch rim */}
        <ellipse cx={0} cy={2} rx={15.5} ry={14.5} fill="#FFFDFE" stroke="#DCD5EA" strokeWidth={1.6} />
        {/* Bright pink Y-shaped stitched nose */}
        <path
          d="M-5,-3 L0,2.5 L5,-3 M0,2.5 L0,8.5"
          stroke="#E8468B"
          strokeWidth={2.8}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />

        {/* Toothpaste foam bubbles if brushing */}
        {foamAtMouth && (
          <g fill="#FFFFFF" stroke="#CFE8F3" strokeWidth={1}>
            <circle cx={11} cy={7} r={5.5} />
            <circle cx={17} cy={4} r={4.2} />
            <circle cx={7} cy={11} r={3.8} />
          </g>
        )}
      </g>

      {/* Poseable Pink-and-White Horizontal Striped Stubby Arms */}
      {renderStripedArm('left', leftArmAngle, leftArmPos[0], leftArmPos[1])}
      {renderStripedArm('right', rightArmAngle, rightArmPos[0], rightArmPos[1])}

      {/* Hand-held props matching armPose */}
      {armPose === 'brush_teeth' && (
        <g transform="translate(20, -20) rotate(-22)">
          <rect x={-4} y={-4} width={48} height={7} rx={3.5} fill="#6BC5D2" stroke="#489AA7" strokeWidth={1.2} />
          <rect x={-10} y={-9} width={12} height={8} rx={2} fill="#FFFFFF" stroke="#CFE3EA" strokeWidth={1} />
        </g>
      )}
      {armPose === 'wash_face' && (
        <rect x={-26} y={-14} width={52} height={22} rx={8} fill="#FFE39F" stroke="#D9B768" strokeWidth={1.5} />
      )}
      {armPose === 'hold_pants' && !wearingPants && (
        <path
          d="M-38,38 L38,38 L34,68 L6,68 L0,54 L-6,68 L-34,68 Z"
          fill="#8EC5E8"
          stroke="#639EC4"
          strokeWidth={1.8}
        />
      )}
      {armPose === 'hold_book' && (
        <g transform="translate(0, 36)">
          <rect x={-36} y={-16} width={35} height={42} rx={4} fill="#FFF7E0" stroke="#D6B27C" strokeWidth={1.6} />
          <rect x={1} y={-16} width={35} height={42} rx={4} fill="#FFE8C2" stroke="#D6B27C" strokeWidth={1.6} />
          <circle cx={18} cy={4} r={8} fill="#95C99A" />
        </g>
      )}
      {armPose === 'eat_spoon' && (
        <g transform="translate(22, -6) rotate(-28)">
          <rect x={0} y={-2.5} width={34} height={5} rx={2.5} fill="#D9A76A" />
          <ellipse cx={-4} cy={0} rx={7} ry={5} fill="#E6B980" />
        </g>
      )}
      {armPose === 'wipe_mouth' && (
        <rect x={4} y={-22} width={24} height={18} rx={4} fill="#FFFFFF" stroke="#DFD9CE" strokeWidth={1.3} />
      )}
    </g>
  );
};

export const DoudouBunnyScene: React.FC<DoudouBunnySceneProps> = ({
  visualStyle,
  sceneId = 'bed_wakeup',
  stageIndex = 0,
  isCelebrating = false,
  isLateDeparture = false,
  specialMode,
}) => {
  const isWatercolor = visualStyle === 'storybook_watercolor';
  const isFlat = visualStyle === 'flat_cutout';

  const wallColor = isWatercolor ? '#FAF3E6' : isFlat ? '#F2FAF7' : '#FFF6EC';
  const floorColor = isWatercolor ? '#EFE2CE' : isFlat ? '#DCEEE7' : '#F3DEC8';
  const woodColor = isFlat ? '#E5B27E' : '#D9A16C';
  const woodDark = isFlat ? '#C8925D' : '#B97E4B';

  const renderSpecialScene = (mode: SpecialSceneMode) => {
    if (mode === 'wake_ready') {
      return (
        <>
          {/* Morning sunrise window */}
          <rect x={250} y={48} width={86} height={92} rx={14} fill="#FFE9B8" stroke={woodColor} strokeWidth={6} />
          <circle cx={293} cy={98} r={22} fill="#FFD06B" />
          <line x1={293} y1={48} x2={293} y2={140} stroke={woodColor} strokeWidth={4} />
          <line x1={250} y1={94} x2={336} y2={94} stroke={woodColor} strokeWidth={4} />
          {/* Cozy wooden bed */}
          <rect x={62} y={226} width={276} height={96} rx={18} fill={woodColor} stroke={woodDark} strokeWidth={3} />
          <rect x={76} y={196} width={96} height={42} rx={16} fill="#FFFDF9" stroke="#E4D7C8" strokeWidth={2} />
          <DoudouBunnyRig styleMode={visualStyle} x={196} y={208} scale={0.88} eyesClosed armPose="rub_eyes" hideLegs />
          <path d="M74,244 C140,224 256,224 326,244 L326,310 L74,310 Z" fill="#FAD7DF" stroke="#E6B2BF" strokeWidth={2.5} />
          <circle cx={136} cy={276} r={9} fill="#FFF4F6" />
          <circle cx={200} cy={268} r={9} fill="#FFF4F6" />
          <circle cx={264} cy={278} r={9} fill="#FFF4F6" />
        </>
      );
    }

    if (mode === 'board_waiting') {
      return (
        <>
          <circle cx={200} cy={195} r={126} fill={isFlat ? '#E5F5EE' : '#FDEEE4'} opacity={0.7} />
          <ellipse cx={200} cy={322} rx={105} ry={18} fill="#E7D1BC" opacity={0.6} />
          <DoudouBunnyRig styleMode={visualStyle} x={200} y={198} scale={0.94} armPose="wave_high" />
        </>
      );
    }

    if (mode === 'bus_depart_ontime') {
      return (
        <>
          {/* Sunny sky & forest hills */}
          <rect x={0} y={0} width={400} height={290} fill="#E8F6FA" />
          <circle cx={78} cy={74} r={28} fill="#FFD464" />
          <path d="M0,268 Q110,220 220,268 T400,260 L400,400 L0,400 Z" fill="#B8DFB2" />
          <rect x={0} y={306} width={400} height={70} fill="#D8D2C9" />
          {/* Yellow Forest Kindergarten School Bus */}
          <rect x={54} y={142} width={292} height={164} rx={32} fill="#FDD256" stroke="#D9A726" strokeWidth={4} />
          <rect x={82} y={168} width={128} height={82} rx={16} fill="#FFFDF8" stroke="#D9A726" strokeWidth={3} />
          <rect x={228} y={168} width={88} height={82} rx={16} fill="#D9F1F8" stroke="#D9A726" strokeWidth={3} />
          <DoudouBunnyRig styleMode={visualStyle} x={146} y={222} scale={0.58} happyEyes armPose="wave_high" wearingShirt wearingBackpack hideLegs />
          <circle cx={116} cy={310} r={26} fill="#55535C" />
          <circle cx={116} cy={310} r={12} fill="#EAE6DF" />
          <circle cx={282} cy={310} r={26} fill="#55535C" />
          <circle cx={282} cy={310} r={12} fill="#EAE6DF" />
        </>
      );
    }

    if (mode === 'daytime_school_dormant') {
      return (
        <>
          {/* Calm quiet empty room with wooden blackboard note: bunny is at kindergarten */}
          <rect x={76} y={82} width={248} height={166} rx={20} fill="#88B392" stroke={woodColor} strokeWidth={10} />
          <circle cx={200} cy={146} r={34} fill="#FDD256" opacity={0.9} />
          <rect x={176} y={134} width={48} height={26} rx={6} fill="#FFFDF6" />
          <circle cx={187} cy={163} r={6} fill="#555" />
          <circle cx={213} cy={163} r={6} fill="#555" />
          <ellipse cx={200} cy={320} rx={118} ry={20} fill="#E5D1BC" opacity={0.55} />
          {/* Little slippers neatly waiting at home */}
          <ellipse cx={176} cy={316} rx={18} ry={10} fill="#F7BAC9" stroke="#E094A8" strokeWidth={1.5} />
          <ellipse cx={220} cy={316} rx={18} ry={10} fill="#F7BAC9" stroke="#E094A8" strokeWidth={1.5} />
        </>
      );
    }

    if (mode === 'afternoon_story' || mode === 'home_rest_late') {
      return (
        <>
          {/* Cozy afternoon armchair reading adventure album */}
          <ellipse cx={200} cy={334} rx={132} ry={22} fill="#E7CFB8" />
          <rect x={86} y={176} width={228} height={138} rx={36} fill="#E9B896" stroke="#C8936E" strokeWidth={3} />
          <DoudouBunnyRig
            styleMode={visualStyle}
            x={200}
            y={204}
            scale={0.86}
            happyEyes={mode === 'afternoon_story'}
            armPose="hold_book"
            wearingShirt
          />
          {mode === 'afternoon_story' && (
            <>
              <path d="M92,102 L97,114 L110,116 L100,125 L103,138 L92,131 L81,138 L84,125 L74,116 L87,114 Z" fill="#F9C94E" />
              <path d="M310,96 L314,106 L325,107 L317,114 L319,125 L310,119 L301,125 L303,114 L295,107 L306,106 Z" fill="#F9C94E" />
            </>
          )}
        </>
      );
    }

    // night_sleep
    return (
      <>
        <rect x={0} y={0} width={400} height={400} fill="#25293C" />
        <circle cx={306} cy={82} r={24} fill="#FBE39E" />
        <circle cx={316} cy={76} r={20} fill="#25293C" />
        <circle cx={104} cy={88} r={3} fill="#FFF6CC" />
        <circle cx={158} cy={62} r={2.5} fill="#FFF6CC" />
        <circle cx={238} cy={104} r={2.5} fill="#FFF6CC" />
        <rect x={64} y={232} width={272} height={96} rx={18} fill="#70584B" />
        <rect x={80} y={204} width={96} height={38} rx={15} fill="#EAE4EE" />
        <DoudouBunnyRig styleMode={visualStyle} x={198} y={214} scale={0.86} eyesClosed hideLegs />
        <path d="M74,250 C145,232 255,232 326,250 L326,316 L74,316 Z" fill="#5D6B99" stroke="#49557D" strokeWidth={2} />
      </>
    );
  };

  const renderEventStages = () => {
    switch (sceneId) {
      case 'bed_wakeup': {
        if (isCelebrating) {
          return (
            <>
              <rect x={256} y={48} width={84} height={86} rx={12} fill="#FFEAB8" stroke={woodColor} strokeWidth={5} />
              <circle cx={298} cy={91} r={20} fill="#FFCC5C" />
              <ellipse cx={200} cy={334} rx={120} ry={22} fill="#F2CFD7" />
              <DoudouBunnyRig styleMode={visualStyle} x={200} y={196} scale={0.92} happyEyes armPose="wave_high" />
            </>
          );
        }
        if (stageIndex === 0) {
          return renderSpecialScene('wake_ready');
        }
        // Stage 1: Quilt folded open, bunny sitting up ready to step into slippers
        return (
          <>
            <rect x={256} y={48} width={84} height={86} rx={12} fill="#FFEAB8" stroke={woodColor} strokeWidth={5} />
            <circle cx={298} cy={91} r={20} fill="#FFCC5C" />
            <rect x={60} y={230} width={280} height={92} rx={18} fill={woodColor} stroke={woodDark} strokeWidth={3} />
            <DoudouBunnyRig styleMode={visualStyle} x={190} y={188} scale={0.86} armPose="rest" />
            <path d="M220,256 L328,256 L328,312 L205,312 Z" fill="#FAD7DF" stroke="#E6B2BF" strokeWidth={2} />
            <ellipse cx={140} cy={344} rx={18} ry={9} fill="#F8C89B" />
            <ellipse cx={182} cy={344} rx={18} ry={9} fill="#F8C89B" />
          </>
        );
      }

      case 'wardrobe_dress': {
        return (
          <>
            {/* Cozy wooden wardrobe in background */}
            <rect x={54} y={56} width={108} height={224} rx={14} fill="#E9C59E" stroke={woodColor} strokeWidth={4} />
            <line x1={108} y1={60} x2={108} y2={276} stroke={woodColor} strokeWidth={3} />
            <circle cx={98} cy={168} r={4} fill={woodDark} />
            <circle cx={118} cy={168} r={4} fill={woodDark} />
            {/* Standing mirror on right */}
            <ellipse cx={322} cy={176} rx={36} ry={78} fill="#E2F2F8" stroke={woodColor} strokeWidth={6} />
            <ellipse cx={210} cy={334} rx={118} ry={20} fill="#EAD5BE" />

            {isCelebrating ? (
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={210}
                y={198}
                scale={0.92}
                happyEyes
                armPose="wave_high"
                wearingPants
                wearingShirt
              />
            ) : stageIndex === 0 ? (
              /* Stage 0: Holding & putting on little blue pants */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={210}
                y={202}
                scale={0.9}
                armPose="hold_pants"
                wearingPants={false}
                wearingShirt={false}
              />
            ) : stageIndex === 1 ? (
              /* Stage 1: Pants ON, pulling on cozy cream cardigan shirt */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={210}
                y={200}
                scale={0.9}
                armPose="pull_shirt"
                wearingPants
                wearingShirt
              />
            ) : (
              /* Stage 2: Pants & shirt neatly on, tidying collar & socks */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={210}
                y={198}
                scale={0.9}
                happyEyes
                armPose="rest"
                wearingPants
                wearingShirt
              />
            )}
          </>
        );
      }

      case 'sink_wash': {
        return (
          <>
            {/* Bathroom soft tiles & round wooden mirror */}
            <circle cx={200} cy={112} r={58} fill="#DFF1F8" stroke={woodColor} strokeWidth={7} />
            {/* Washbasin counter & faucet */}
            <rect x={68} y={248} width={264} height={26} rx={10} fill="#FFFDF9" stroke="#D5DFE3" strokeWidth={2.5} />
            <path d="M282,248 L282,222 Q282,210 268,210 L260,210" stroke="#9BB4BE" strokeWidth={6} strokeLinecap="round" fill="none" />
            {/* Rinsing cup & folded towel */}
            <rect x={92} y={216} width={24} height={32} rx={5} fill="#9AD6C6" />
            <rect x={302} y={228} width={34} height={18} rx={6} fill="#FFE29A" />
            {/* Little wooden step stool */}
            <rect x={144} y={322} width={112} height={22} rx={7} fill={woodColor} stroke={woodDark} strokeWidth={2} />
            <rect x={156} y={342} width={14} height={18} rx={3} fill={woodDark} />
            <rect x={230} y={342} width={14} height={18} rx={3} fill={woodDark} />

            {isCelebrating ? (
              <>
                <DoudouBunnyRig styleMode={visualStyle} x={200} y={194} scale={0.88} happyEyes armPose="wave_high" wearingPants wearingShirt />
                <path d="M108,142 L112,152 L122,156 L112,160 L108,170 L104,160 L94,156 L104,152 Z" fill="#7BD3EA" />
                <path d="M296,136 L300,146 L310,150 L300,154 L296,164 L292,154 L282,150 L292,146 Z" fill="#7BD3EA" />
              </>
            ) : stageIndex === 0 ? (
              /* Stage 0: Brushing teeth with soft toothpaste foam */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={200}
                y={196}
                scale={0.88}
                armPose="brush_teeth"
                foamAtMouth
                wearingPants
                wearingShirt
              />
            ) : (
              /* Stage 1: Washing & wiping face clean with soft yellow towel */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={200}
                y={196}
                scale={0.88}
                happyEyes
                armPose="wash_face"
                wearingPants
                wearingShirt
              />
            )}
          </>
        );
      }

      case 'toilet_sit': {
        if (isCelebrating) {
          // Celebrating 3s: Flushing & washing hands with soap bubbles at sink!
          return (
            <>
              <rect x={78} y={248} width={244} height={26} rx={10} fill="#FFFDF9" stroke="#D5DFE3" strokeWidth={2.5} />
              <path d="M266,248 L266,216 Q266,204 250,204 L238,204" stroke="#9BB4BE" strokeWidth={6} strokeLinecap="round" fill="none" />
              <path d="M238,210 L238,246" stroke="#8BD6F2" strokeWidth={5} strokeDasharray="6 4" />
              <DoudouBunnyRig styleMode={visualStyle} x={196} y={194} scale={0.88} happyEyes armPose="wash_hands" />
              <g fill="#FFFFFF" stroke="#BAE4F5" strokeWidth={1.5}>
                <circle cx={188} cy={234} r={10} />
                <circle cx={204} cy={230} r={12} />
                <circle cx={218} cy={236} r={9} />
                <circle cx={198} cy={242} r={8} />
              </g>
            </>
          );
        }
        // Calmly sitting on neat little white potty reading picture book (zero rush!)
        return (
          <>
            <ellipse cx={200} cy={336} rx={116} ry={18} fill="#DFECEA" />
            {/* Cute clean toddler potty */}
            <rect x={128} y={224} width={144} height={96} rx={28} fill="#FFFFFF" stroke="#CFDCE0" strokeWidth={3} />
            <rect x={116} y={168} width={26} height={84} rx={12} fill="#FFFFFF" stroke="#CFDCE0" strokeWidth={3} />
            {/* Tissue roll holder on wall */}
            <rect x={294} y={182} width={38} height={32} rx={6} fill="#FFFFFF" stroke="#CFDCE0" strokeWidth={2} />
            <DoudouBunnyRig styleMode={visualStyle} x={200} y={184} scale={0.86} armPose="hold_book" />
          </>
        );
      }

      case 'table_breakfast': {
        return (
          <>
            {/* Bunny sits behind cozy breakfast table wearing yellow bib */}
            <DoudouBunnyRig
              styleMode={visualStyle}
              x={200}
              y={178}
              scale={0.88}
              happyEyes={isCelebrating || stageIndex === 2}
              armPose={isCelebrating ? 'wave_high' : stageIndex === 2 ? 'wipe_mouth' : 'eat_spoon'}
              wearingPants
              wearingShirt
              wearingBib
              hideLegs
            />
            {/* Warm oak dining table in foreground */}
            <rect x={54} y={256} width={292} height={86} rx={18} fill={woodColor} stroke={woodDark} strokeWidth={3} />
            {/* Milk cup */}
            <rect x={268} y={214} width={32} height={44} rx={8} fill="#FFFDF8" stroke="#D8D2C5" strokeWidth={2} />
            <rect x={272} y={226} width={24} height={28} rx={4} fill="#FFF3D1" />
            {/* Breakfast bowl changing across 3 stages: full -> half -> empty! */}
            <g transform="translate(188, 244)">
              {stageIndex === 0 && !isCelebrating && (
                <>
                  <ellipse cx={0} cy={-10} rx={38} ry={16} fill="#FCE394" />
                  <circle cx={-12} cy={-14} r={11} fill="#FFF9EC" stroke="#E5D2B0" strokeWidth={1.5} />
                  <circle cx={12} cy={-13} r={10} fill="#FFF9EC" stroke="#E5D2B0" strokeWidth={1.5} />
                </>
              )}
              {stageIndex === 1 && !isCelebrating && (
                <>
                  <ellipse cx={0} cy={-4} rx={34} ry={10} fill="#FCE394" />
                  <circle cx={4} cy={-7} r={9} fill="#FFF9EC" stroke="#E5D2B0" strokeWidth={1.5} />
                </>
              )}
              <path d="M-44,-6 C-42,20 42,20 44,-6 Z" fill="#92C9B1" stroke="#6BA38B" strokeWidth={2} />
            </g>
          </>
        );
      }

      case 'door_shoes': {
        if (isCelebrating) {
          return renderSpecialScene(isLateDeparture ? 'home_rest_late' : 'bus_depart_ontime');
        }
        return (
          <>
            {/* Entryway wooden door & shoe bench */}
            <rect x={258} y={46} width={96} height={268} rx={12} fill="#E6C39C" stroke={woodColor} strokeWidth={4} />
            <circle cx={274} cy={184} r={5.5} fill={woodDark} />
            <rect x={64} y={282} width={156} height={36} rx={10} fill={woodColor} stroke={woodDark} strokeWidth={2.5} />
            <ellipse cx={200} cy={336} rx={132} ry={18} fill="#E6D2BC" />

            {stageIndex === 0 ? (
              /* Stage 0: Sitting on shoe bench putting on little shoes */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={152}
                y={202}
                scale={0.86}
                armPose="put_shoes"
                wearingPants
                wearingShirt
                wearingShoes
              />
            ) : (
              /* Stage 1: Shoes on, wearing yellow backpack & cyan water bottle ready at door! */
              <DoudouBunnyRig
                styleMode={visualStyle}
                x={186}
                y={196}
                scale={0.9}
                happyEyes
                armPose="wave_high"
                wearingPants
                wearingShirt
                wearingShoes
                wearingBackpack
              />
            )}
          </>
        );
      }
    }
  };

  return (
    <svg
      viewBox="0 0 400 400"
      className={`doudou-scene-svg style-${visualStyle}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="bunnyPlushBody" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#FFE1E9" />
          <stop offset="58%" stopColor="#F7BECB" />
          <stop offset="100%" stopColor="#EAA3B5" />
        </radialGradient>
        <radialGradient id="minkyBumpGrad" cx="32%" cy="28%" r="70%">
          <stop offset="0%" stopColor="#FFF0F4" />
          <stop offset="65%" stopColor="#F9C6D3" />
          <stop offset="100%" stopColor="#E79FB2" />
        </radialGradient>
        <filter id="watercolorPaperFilter" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="3" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </defs>

      {/* Cozy Room Background */}
      <rect x={0} y={0} width={400} height={400} fill={wallColor} />
      <rect x={0} y={296} width={400} height={104} fill={floorColor} />
      <line x1={0} y1={296} x2={400} y2={296} stroke={woodColor} strokeWidth={3} opacity={0.45} />

      <g filter={isWatercolor ? 'url(#watercolorPaperFilter)' : undefined}>
        {specialMode ? renderSpecialScene(specialMode) : renderEventStages()}
      </g>
    </svg>
  );
};
