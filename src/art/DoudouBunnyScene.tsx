import React from 'react';
import type { BreakfastVariantId, OutfitVariantId, SceneId } from '../core/types';
import { resolvePlushSceneImage, type SpecialSceneMode } from './sceneManifest';

interface DoudouBunnySceneProps {
  sceneId?: SceneId;
  stageIndex?: number;
  isCelebrating?: boolean;
  isLateDeparture?: boolean;
  specialMode?: SpecialSceneMode;
  isNightDim?: boolean;
  outfitId?: OutfitVariantId;
  breakfastId?: BreakfastVariantId;
}

/**
 * Full-bleed Soft-Light Plush Dollhouse Theater Stage (方案一).
 * Positions the miniature room & plush bunny comfortably in the left 60% of the iPad Landscape screen
 * with a warm sunlit ambient blend into the frosted cream right island, keeping the room background
 * rock-steady while active scenes play gentle stop-motion loops. Zero click reactions (anti-screen-addiction).
 */
export const DoudouBunnyScene: React.FC<DoudouBunnySceneProps> = ({
  sceneId,
  stageIndex = 0,
  isCelebrating = false,
  isLateDeparture = false,
  specialMode,
  isNightDim = false,
  outfitId = 'sunny_cardigan',
  breakfastId = 'porridge_buns',
}) => {
  const src = resolvePlushSceneImage({
    sceneId,
    stageIndex,
    isCelebrating,
    isLateDeparture,
    specialMode,
    outfitId,
    breakfastId,
  });

  return (
    <div className={`plush-stage-backdrop ${isNightDim ? 'is-night' : ''}`} aria-hidden="true">
      <div className="plush-photo-frame">
        <img
          key={src}
          src={src}
          alt=""
          className="plush-photo-img"
          draggable={false}
        />
      </div>
      <div className="plush-sunlight-blend" />
    </div>
  );
};
