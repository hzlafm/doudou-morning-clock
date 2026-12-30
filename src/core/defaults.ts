import type {
  BedtimeActivityId,
  BedtimeFlowConfig,
  BedtimeModeId,
  BedtimeModeOption,
  BreakfastVariantId,
  BreakfastVariantOption,
  BunnyCoatId,
  BunnyCoatOption,
  ChildProfile,
  DinnerFlowConfig,
  DinnerVariantId,
  DinnerVariantOption,
  EventDefinition,
  FlowDefinition,
  GardenGuestId,
  GardenGuestOption,
  OutfitVariantId,
  OutfitVariantOption,
  ScheduleOverrideConfig,
  StarLedger,
  VoicePackId,
  VoicePackOption,
  WishItem,
} from './types';

export const DEFAULT_VOICE_PACK_ID: VoicePackId = 'longpaopao';

export const DEFAULT_BUNNY_COAT_ID: BunnyCoatId = 'sakura';

export const DEFAULT_CHILD_NICKNAME = '柚柚';

export const WAKEUP_MUSIC_TRACK = {
  title: '幼儿园起床歌',
  fileName: 'kindergarten_wakeup.mp3',
} as const;

export const BUNNY_COAT_OPTIONS: BunnyCoatOption[] = [
  { id: 'sakura', label: '樱花粉', swatchFill: '#F3A8B7', swatchRim: '#D6899A' },
  { id: 'grey', label: '灰蓝兔', swatchFill: '#98A2AF', swatchRim: '#7D8794' },
  { id: 'cream', label: '奶白糯米', swatchFill: '#EAE0D5', swatchRim: '#C8B6A5' },
  { id: 'caramel', label: '奶油橘', swatchFill: '#E8B278', swatchRim: '#C48A4F' },
];

export const DEFAULT_GARDEN_GUEST_ID: GardenGuestId = 'orange_cat';

export const GARDEN_GUESTS: readonly GardenGuestOption[] = [
  {
    id: 'orange_cat',
    label: '橘斑猫',
    speciesKind: 'cat',
    swatchFill: '#F19442',
    swatchAccent: '#C8651E',
    greetingNote: '尾巴翘翘的橘斑猫来花园追毛线球啦',
  },
  {
    id: 'golden_dog',
    label: '暖阳金毛犬',
    speciesKind: 'dog',
    swatchFill: '#E5AE54',
    swatchAccent: '#B67A2E',
    greetingNote: '摇着蓬松大尾巴的金毛犬在草坪上等你咯',
  },
  {
    id: 'black_cat',
    label: '小黑猫',
    speciesKind: 'cat',
    swatchFill: '#242228',
    swatchAccent: '#F5C445',
    greetingNote: '亮晶晶金色眼睛的小黑猫悄悄来串门啦',
  },
  {
    id: 'pug_dog',
    label: '憨憨巴哥犬',
    speciesKind: 'dog',
    swatchFill: '#DFC8A6',
    swatchAccent: '#43342E',
    greetingNote: '卷卷尾巴的小巴哥迈着欢快小步来玩咯',
  },
  {
    id: 'brown_dog',
    label: '可可垂耳犬',
    speciesKind: 'dog',
    swatchFill: '#9B6743',
    swatchAccent: '#653C23',
    greetingNote: '一对软软长垂耳的可可小狗来花园做客啦',
  },
  {
    id: 'dachshund_dog',
    label: '黑棕腊肠犬',
    speciesKind: 'dog',
    swatchFill: '#332622',
    swatchAccent: '#D48E48',
    greetingNote: '长身短腿的小腊肠一扭一扭跑进草坪咯',
  },
  {
    id: 'hamster',
    label: '团团小仓鼠',
    speciesKind: 'hamster',
    swatchFill: '#F0BE73',
    swatchAccent: '#FFF4DF',
    greetingNote: '腮帮鼓鼓的团团小仓鼠也来追毛线球啦',
  },
] as const;

export const GARDEN_GUEST_BY_ID: Record<GardenGuestId, GardenGuestOption> = Object.fromEntries(
  GARDEN_GUESTS.map((g) => [g.id, g])
) as Record<GardenGuestId, GardenGuestOption>;

export const DEFAULT_OUTFIT_ID: OutfitVariantId = 'sunny_cardigan';

export const DEFAULT_BREAKFAST_ID: BreakfastVariantId = 'porridge_buns';

export const DEFAULT_DINNER_VARIANT_ID: DinnerVariantId = 'pumpkin_riceball';

export const DINNER_VARIANTS: readonly DinnerVariantOption[] = [
  { id: 'pumpkin_riceball', label: '南瓜浓汤配海苔小饭团与西兰花' },
  { id: 'tomato_egg', label: '番茄滑蛋配软糯白米饭与青菜' },
  { id: 'stew_pot', label: '胡萝卜土豆暖炖盅配甜玉米段' },
] as const;

export const OUTFIT_VARIANTS: OutfitVariantOption[] = [
  {
    id: 'sunny_cardigan',
    label: '鹅黄暖阳小背心套',
    dressStageCaptions: [
      '乖乖兔凑近藤编小衣筐，拍拍叠得软软的鹅黄小背心…',
      '套上暖暖的鹅黄针织小背心啦，抖抖绒毛真合身！',
      '鹅黄小背心穿得整整齐齐，转个圈照照镜子～',
    ],
  },
  {
    id: 'mint_cardigan',
    label: '薄荷森系小背心套',
    dressStageCaptions: [
      '乖乖兔凑近藤编小衣筐，拍拍叠得软软的薄荷绿小背心…',
      '套上清新的薄荷绿针织小背心啦，抖抖绒毛真精神！',
      '薄荷绿小背心穿得清爽又合身，转个圈照照镜子～',
    ],
  },
  {
    id: 'sky_cardigan',
    label: '晴空云朵小背心套',
    dressStageCaptions: [
      '乖乖兔凑近藤编小衣筐，拍拍叠得软软的晴空蓝小背心…',
      '套上柔软的晴空蓝针织小背心啦，抖抖绒毛真好看！',
      '晴空蓝小背心穿得整整齐齐，转个圈照照镜子～',
    ],
  },
];

export const BREAKFAST_VARIANTS: BreakfastVariantOption[] = [
  {
    id: 'porridge_buns',
    label: '脆甜小胡萝卜配菜叶',
    breakfastStageCaptions: [
      '乖乖兔坐在小木桌旁，双手捧起香脆的胡萝卜闻了闻～',
      '咔嚓咔嚓咬着脆胡萝卜，专心一口一口吃真香！',
      '小碟子吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
  },
  {
    id: 'milk_toast',
    label: '红润甜苹果瓣配菜叶',
    breakfastStageCaptions: [
      '乖乖兔坐在小木桌旁，双手捧起红润的甜苹果瓣闻了闻～',
      '咔嚓咔嚓啃着甜苹果瓣，专心一口一口吃真香！',
      '苹果瓣吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
  },
  {
    id: 'milk_buns',
    label: '嫩绿鲜菜叶配小蔬果',
    breakfastStageCaptions: [
      '乖乖兔坐在小木桌旁，双手捧起水灵灵的嫩绿菜叶闻了闻～',
      '沙沙沙嚼着鲜嫩青菜叶，专心一口一口吃真香！',
      '小盘子吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
  },
];

export function resolveEventStageCaption(
  event: EventDefinition,
  stageIndex: number,
  outfitId: OutfitVariantId = DEFAULT_OUTFIT_ID,
  breakfastId: BreakfastVariantId = DEFAULT_BREAKFAST_ID
): string {
  if (event.id === 'dress') {
    const outfit = OUTFIT_VARIANTS.find((v) => v.id === outfitId) ?? OUTFIT_VARIANTS[0];
    return outfit.dressStageCaptions[stageIndex] ?? outfit.dressStageCaptions[0];
  }
  if (event.id === 'breakfast') {
    const breakfast = BREAKFAST_VARIANTS.find((v) => v.id === breakfastId) ?? BREAKFAST_VARIANTS[0];
    return breakfast.breakfastStageCaptions[stageIndex] ?? breakfast.breakfastStageCaptions[0];
  }
  return event.stageCaptions[stageIndex] ?? event.prompts.startText;
}

export const VOICE_PACKS: VoicePackOption[] = [
  {
    id: 'longpaopao',
    label: '龙泡泡 · 软糯卡通',
    description: '软糯可爱的 5 岁小动物卡通音',
  },
  {
    id: 'longjielidou',
    label: '龙杰力豆 · 天真男童',
    description: '活泼俏皮的 5 岁天真男童音',
  },
  {
    id: 'zhiying',
    label: '知颖 · 软萌童声',
    description: '软萌清甜的童声陪伴',
  },
  {
    id: 'zhiqi',
    label: '知琪 · 温柔女声',
    description: '清澈温柔的姐姐音，讲故事更安心',
  },
];

export const DEFAULT_EVENTS: EventDefinition[] = [
  {
    id: 'wakeup',
    title: '起床',
    role: 'required',
    audioMode: 'companion',
    plannedMin: 2,
    minFloorMin: 1,
    stageCount: 2,
    actionButtonLabel: '我起床啦',
    sceneId: 'bed_wakeup',
    iconId: 'sun_wake',
    stageCaptions: ['乖乖兔在软软的云朵圆窝里伸个大懒腰打哈欠…', '乖乖兔蓄力蹦起一个元气早安跳，精神满满啦！'],
    prompts: {
      startText: '早上好呀，太阳出来啦！快走出房间拍拍我，叫醒乖乖兔起床吧。',
      doneText: '哇，你这么快就起床啦，乖乖兔也掀开小被子坐起来咯！',
    },
  },
  {
    id: 'dress',
    title: '换衣服',
    role: 'required',
    audioMode: 'companion',
    plannedMin: 5,
    minFloorMin: 3,
    stageCount: 3,
    actionButtonLabel: '我穿好啦',
    sceneId: 'wardrobe_dress',
    iconId: 'cardigan_dress',
    stageCaptions: [
      '乖乖兔凑近藤编小衣筐，拍拍叠得软软的鹅黄小背心…',
      '套上暖暖的鹅黄针织小背心啦，抖抖绒毛真合身！',
      '鹅黄小背心穿得整整齐齐，转个圈照照镜子～',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '现在我们一起换衣服吧，乖乖兔也把小裤子和上衣拿出来啦。',
      doneText: '衣服穿得真精神！乖乖兔也穿得整整齐齐啦。',
    },
  },
  {
    id: 'wash',
    title: '刷牙洗脸',
    role: 'required',
    audioMode: 'companion',
    plannedMin: 4,
    minFloorMin: 3,
    stageCount: 2,
    actionButtonLabel: '我洗好啦',
    sceneId: 'sink_wash',
    iconId: 'toothbrush_wash',
    stageCaptions: ['乖乖兔在矮木洗漱台旁，双爪交替揉揉小脸冒泡泡…', '把长耳朵轻轻拢下来理顺绒毛，干净又闪亮～'],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '我们去洗漱台刷牙洗脸吧，把小牙齿刷得白白的。',
      doneText: '脸蛋亮晶晶、牙齿白又香，真干净呀！',
    },
  },
  {
    id: 'toilet',
    title: '上厕所',
    role: 'on_demand',
    audioMode: 'gentle_no_rush',
    plannedMin: 5,
    minFloorMin: 3,
    stageCount: 2,
    actionButtonLabel: '上完洗手啦',
    sceneId: 'toilet_sit',
    iconId: 'waterdrop_toilet',
    stageCaptions: ['乖乖兔乖乖坐在小马桶上慢慢想事情，不着急慢慢来～', '盖好小马桶盖，搓出香香的肥皂泡泡把小爪洗干净！'],
    prompts: {
      startText: '不着急慢慢来，乖乖兔也乖乖坐着安安静静陪着你。',
      doneText: '冲冲水，再搓搓肥皂泡泡把小手洗干净，做得真好！',
    },
  },
  {
    id: 'breakfast',
    title: '吃早点',
    role: 'required',
    audioMode: 'companion',
    plannedMin: 11,
    minFloorMin: 8,
    stageCount: 3,
    actionButtonLabel: '我吃完啦',
    sceneId: 'table_breakfast',
    iconId: 'porridge_breakfast',
    stageCaptions: [
      '乖乖兔坐在小木桌旁，双手捧起香脆的胡萝卜闻了闻～',
      '咔嚓咔嚓咬着脆胡萝卜，专心一口一口吃真香！',
      '小碟子吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '开饭啦，坐下来安安静静吃早点吧，乖乖兔也双手捧好脆甜蔬果咯。',
      doneText: '小肚子吃得饱饱的，今天一整天都有力气啦！',
    },
  },
  {
    id: 'shoes',
    title: '穿鞋拿书包',
    role: 'required',
    audioMode: 'companion',
    plannedMin: 3,
    minFloorMin: 2,
    stageCount: 2,
    actionButtonLabel: '背好出发啦',
    sceneId: 'door_shoes',
    iconId: 'backpack_shoes',
    stageCaptions: ['门口小地垫摆好了同色小布鞋，乖乖兔整理齐整等着出发…', '小长凳上放好同色书包和水壶，戴上同色小布帽准备上校车咯！'],
    prompts: {
      hasLastMinCue: true,
      startText: '最后一关啦，去门口穿上鞋子、背好小书包，看看小水壶带齐了吗？',
      doneText: '小书包小水壶都带齐啦，我们开心去上幼儿园咯！',
      checklistNote: '小书包、小水壶今天带齐了吗？',
    },
  },
];

export const DEFAULT_MORNING_FLOW: FlowDefinition = {
  startClock: '08:00',
  deadlineClock: '08:30',
  morningWindowStartClock: '05:30',
  morningWindowEndClock: '10:30',
  storyWindowStartClock: '16:30',
  storyWindowEndClock: '19:30',
  wakeupMusicEnabled: true,
  liteReminderMode: false,
  items: [
    { eventId: 'wakeup', position: 'fixed_first', order: 0 },
    { eventId: 'dress', position: 'flexible_middle', order: 1 },
    { eventId: 'wash', position: 'flexible_middle', order: 2 },
    { eventId: 'breakfast', position: 'flexible_middle', order: 3 },
    { eventId: 'toilet', position: 'flexible_middle', order: 4 },
    { eventId: 'shoes', position: 'fixed_last', order: 5 },
  ],
};

export const DEFAULT_DINNER_FLOW: DinnerFlowConfig = {
  enabled: true,
  scheduleMode: 'every_day',
  windowStartClock: '17:00',
  windowEndClock: '20:30',
  washMin: 2,
  eatMin: 20,
  rinseMin: 2,
};

export const DINNER_STEP_IDS = ['dinner_wash', 'dinner_eat', 'dinner_rinse'] as const;

export const DEFAULT_DINNER_EVENTS: EventDefinition[] = [
  {
    id: 'dinner_wash',
    title: '饭前洗手',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_DINNER_FLOW.washMin,
    minFloorMin: DEFAULT_DINNER_FLOW.washMin,
    stageCount: 2,
    actionButtonLabel: '我洗好手啦',
    sceneId: 'dinner_handwash',
    iconId: 'soap_handwash',
    stageCaptions: [
      '乖乖兔在矮木洗手台旁搓出香香泡泡，把小爪子洗干净…',
      '冲掉泡泡甩甩水珠、拿小毛巾擦干手，准备上桌开饭啦！',
    ],
    prompts: {
      hasMidCue: true,
      startText: '晚饭开饭啦，我们先去洗漱台搓泡泡洗干净小手吧。',
      doneText: '小手香喷喷亮晶晶！快去餐桌坐端正准备开吃咯。',
    },
  },
  {
    id: 'dinner_eat',
    title: '专心吃晚饭',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_DINNER_FLOW.eatMin,
    minFloorMin: DEFAULT_DINNER_FLOW.eatMin,
    stageCount: 3,
    actionButtonLabel: '我吃完啦',
    sceneId: 'table_dinner',
    iconId: 'bowl_dinner',
    stageCaptions: [
      '餐厅暖灯亮起来啦，乖乖兔坐端正准备一口一口专心吃晚饭…',
      '慢慢细嚼不走神，给肚子里的小精灵送上满满营养～',
      '吃饱饱准备拿纸巾擦干净小嘴巴，把小碗轻轻推好咯！',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '坐稳小椅子不跑下桌玩玩具，我们专心把晚饭吃香香吧！',
      doneText: '晚饭顺利吃完啦，肚子里的小精灵开心欢呼长高高、力气大大！',
    },
  },
  {
    id: 'dinner_rinse',
    title: '饭后漱口',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_DINNER_FLOW.rinseMin,
    minFloorMin: DEFAULT_DINNER_FLOW.rinseMin,
    stageCount: 2,
    actionButtonLabel: '漱好口啦',
    sceneId: 'dinner_rinse',
    iconId: 'cup_rinse',
    stageCaptions: [
      '乖乖兔端起漱口杯喝口温水，鼓起腮帮咕噜咕噜漱漱口…',
      '吐掉水再擦干小嘴角，露出干干净净亮晶晶的小兔牙！',
    ],
    prompts: {
      hasMidCue: true,
      startText: '最后一步饭后漱口，把小牙齿缝里的小碎渣冲干净吧！',
      doneText: '晚饭三步全部通关，送你一颗闪亮的晚饭小星星！',
    },
  },
];

export const DEFAULT_BEDTIME_MODE_ID: BedtimeModeId = 'no_bath';

export const BEDTIME_ACTIVITY_IDS: readonly BedtimeActivityId[] = [
  'bed_story',
  'bed_pretend',
] as const;

export const BEDTIME_ACTIVITY_MIN_FLOOR_MIN = 6;

export const BEDTIME_AUTO_GOODNIGHT_GRACE_MS = 180_000;

export const DEFAULT_BEDTIME_FLOW: BedtimeFlowConfig = {
  enabled: true,
  scheduleMode: 'every_day',
  windowStartClock: '19:30',
  windowEndClock: '22:30',
  targetSleepClock: '21:30',
  brushMin: 4,
  footbathMin: 6,
  washBumMin: 3,
  bathMin: 12,
  bathHairMin: 15,
  blowdryMin: 4,
  lotionMin: 3,
  activityMin: 10,
};

export const BEDTIME_MODES: readonly BedtimeModeOption[] = [
  {
    id: 'no_bath',
    label: '今晚不洗澡 · 泡脚洗漱',
    shortLabel: '不洗澡 · 泡脚',
    summary: '刷牙洗脸 · 暖暖泡脚 · 洗小屁股 · 涂香香穿睡衣',
    iconId: 'footbath_tub',
    stepIds: ['bed_brush', 'bed_footbath', 'bed_wash_bum', 'bed_lotion'],
  },
  {
    id: 'bath_only',
    label: '今晚洗澡 · 不洗头',
    shortLabel: '洗澡不洗头',
    summary: '刷牙洗脸 · 温水洗澡 · 涂香香穿睡衣',
    iconId: 'bathtub_duck',
    stepIds: ['bed_brush', 'bed_bath', 'bed_lotion'],
  },
  {
    id: 'bath_and_hair',
    label: '今晚洗澡又洗头',
    shortLabel: '洗澡又洗头',
    summary: '刷牙洗脸 · 洗澡洗头 · 吹干头发 · 涂香香穿睡衣',
    iconId: 'shampoo_bath',
    stepIds: ['bed_brush', 'bed_bath_hair', 'bed_blowdry', 'bed_lotion'],
  },
] as const;

export const BEDTIME_MODE_BY_ID: Record<BedtimeModeId, BedtimeModeOption> = Object.fromEntries(
  BEDTIME_MODES.map((m) => [m.id, m])
) as Record<BedtimeModeId, BedtimeModeOption>;

export const DEFAULT_BEDTIME_EVENTS: EventDefinition[] = [
  {
    id: 'bed_brush',
    title: '刷牙洗脸',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.brushMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.brushMin,
    stageCount: 2,
    actionButtonLabel: '我洗好啦',
    sceneId: 'bed_brush',
    iconId: 'toothbrush_night',
    stageCaptions: [
      '乖乖兔踩上小脚凳捧好小牙刷，认认真真刷出柔和白泡沫…',
      '端起黄色漱口杯咕噜噜漱口，再用温水揉揉小脸擦干爽～',
    ],
    prompts: {
      hasMidCue: true,
      startText: '我们去洗漱台刷牙洗脸吧，把小牙齿刷得干干净净准备睡觉哦。',
      doneText: '小牙齿白白净净、脸蛋清清爽爽，睡前刷牙洗脸完成咯！',
    },
  },
  {
    id: 'bed_footbath',
    title: '暖暖泡脚',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.footbathMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.footbathMin,
    stageCount: 2,
    actionButtonLabel: '泡好擦干啦',
    sceneId: 'bed_footbath',
    iconId: 'footbath_tub',
    stageCaptions: [
      '乖乖兔坐稳矮木凳，把两只后脚丫放进冒热气的小木桶里轻轻晃水…',
      '抬起小脚踩上干爽软垫，拿擦脚小毛巾把脚背脚趾擦得干干爽爽～',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '先等爸爸妈妈试好水温，我们把小脚丫放进温水桶里暖一暖吧。',
      doneText: '小脚丫泡得暖烘烘又干爽，今晚一定睡得特别香！',
    },
  },
  {
    id: 'bed_wash_bum',
    title: '洗小屁股',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.washBumMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.washBumMin,
    stageCount: 2,
    actionButtonLabel: '洗干净啦',
    sceneId: 'bed_wash_bum',
    iconId: 'bubbles_bum',
    stageCaptions: [
      '暖水盆冒着绵密云朵泡泡，乖乖兔站在防滑垫上轻轻温水洗清爽…',
      '拿专用小毛巾拍干小尾巴根部，清清爽爽抖一抖蓬松圆尾巴～',
    ],
    prompts: {
      hasMidCue: true,
      startText: '让爸爸妈妈调好温温的水，把小屁股洗得干干净净吧。',
      doneText: '洗得干干净净、清清爽爽啦！',
    },
  },
  {
    id: 'bed_bath',
    title: '温水洗澡',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.bathMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.bathMin,
    stageCount: 2,
    actionButtonLabel: '我洗好澡啦',
    sceneId: 'bed_bath',
    iconId: 'bathtub_duck',
    stageCaptions: [
      '淋浴房飘起柔和温水雾，乖乖兔坐在满是白泡泡和小黄鸭的浴盆里洗澡…',
      '关掉花洒披上暖奶油大浴巾，把小身子擦得干干爽爽不着凉～',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '等爸爸妈妈试好水温再进浴室，注意脚下防滑，冲个暖暖的温水澡吧。',
      doneText: '温水澡洗得真舒坦，干干净净暖乎乎的！',
    },
  },
  {
    id: 'bed_bath_hair',
    title: '洗澡洗头',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.bathHairMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.bathHairMin,
    stageCount: 3,
    actionButtonLabel: '洗好澡和头啦',
    sceneId: 'bed_bath_hair',
    iconId: 'shampoo_bath',
    stageCaptions: [
      '乖乖兔紧闭双眼微微仰头，揉出高高的冰淇淋尖尖洗发泡泡帽…',
      '柔和温水冲净头顶和身子上的泡泡，轻轻拍拍水上漂着的小黄鸭～',
      '水雾停下，先拿干毛巾包好两只湿长耳朵，再裹紧暖暖的大浴巾！',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '等大人试好水温，揉洗发泡泡时闭紧小眼睛微微仰头，把头发和身子都洗香香吧！',
      doneText: '从头到脚都洗得清清爽爽，真勇敢！',
    },
  },
  {
    id: 'bed_blowdry',
    title: '吹干头发',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.blowdryMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.blowdryMin,
    stageCount: 2,
    actionButtonLabel: '头发吹干啦',
    sceneId: 'bed_blowdry',
    iconId: 'hair_dryer',
    stageCaptions: [
      '圆镜前飘起柔和暖风气流，乖乖兔的两只湿长耳朵随风轻轻摆动…',
      '收起吹风机拿起原木小木梳，把长耳朵绒毛梳得蓬松又顺滑～',
    ],
    prompts: {
      hasMidCue: true,
      startText: '请爸爸妈妈拿吹风机帮柚柚把头发根根吹干，小朋友不自己碰插电的吹风机哦。',
      doneText: '小头发蓬松干爽、暖烘烘的像棉花糖一样！',
    },
  },
  {
    id: 'bed_lotion',
    title: '涂香香穿睡衣',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.lotionMin,
    minFloorMin: DEFAULT_BEDTIME_FLOW.lotionMin,
    stageCount: 2,
    actionButtonLabel: '涂好穿好啦',
    sceneId: 'bed_lotion',
    iconId: 'lotion_jar',
    stageCaptions: [
      '床边小凳打开了软陶香香罐，乖乖兔避开眼睛在脸颊轻轻画圈揉面霜…',
      '拍拍小胳膊把一身蓬松绒毛理得柔顺发亮，等柚柚穿好软乎乎的小睡衣～',
    ],
    prompts: {
      hasMidCue: true,
      startText: '避开小眼睛边把面霜轻轻揉开，涂完换上软乎乎的小睡衣吧！',
      doneText: '皮肤滑滑嫩嫩、香喷喷的，睡衣也穿暖和咯！',
    },
  },
  {
    id: 'bed_story',
    title: '听睡前故事',
    role: 'required',
    audioMode: 'gentle_no_rush',
    plannedMin: DEFAULT_BEDTIME_FLOW.activityMin,
    minFloorMin: BEDTIME_ACTIVITY_MIN_FLOOR_MIN,
    stageCount: 2,
    actionButtonLabel: '讲完啦，盖被子睡觉',
    sceneId: 'bed_story',
    iconId: 'storybook_night',
    stageCaptions: [
      '床头暖灯轻轻亮着，乖乖兔趴在云朵窝枕边捧着软陶小绘本安静听故事…',
      '书页轻轻合上，乖乖兔静静陪着柚柚准备钻进暖暖的被窝咯～',
    ],
    prompts: {
      startText: '灯光调柔咯，柚柚靠好枕头安静听爸爸妈妈讲睡前故事吧，我不再插嘴啦。',
      doneText: '盖好小被子，晚安小星星放进罐子里，乖乖兔也闭眼关灯咯，晚安……',
    },
  },
  {
    id: 'bed_pretend',
    title: '床上过家家',
    role: 'required',
    audioMode: 'companion',
    plannedMin: DEFAULT_BEDTIME_FLOW.activityMin,
    minFloorMin: BEDTIME_ACTIVITY_MIN_FLOOR_MIN,
    stageCount: 2,
    actionButtonLabel: '玩好啦，盖被子睡觉',
    sceneId: 'bed_pretend',
    iconId: 'plush_bear_play',
    stageCaptions: [
      '暖暖的床头灯下，乖乖兔抱着软陶小熊布偶轻轻摇晃说着睡前悄悄话…',
      '夜深啦，乖乖兔把小熊布偶放平在枕边，帮它盖好迷你小方毯轻轻拍睡～',
    ],
    prompts: {
      hasMidCue: true,
      hasLastMinCue: true,
      startText: '抱上心爱的小玩偶坐上床，轻声细语玩温和的过家家，不在床上蹦跳哦。',
      doneText: '玩具小伙伴都乖乖睡着啦，送你一颗晚安小星星，我也闭眼关灯咯，晚安……',
    },
  },
];

export const DEFAULT_PROFILE: ChildProfile = {
  childNickname: DEFAULT_CHILD_NICKNAME,
  bunnyCoatId: DEFAULT_BUNNY_COAT_ID,
  hasCompletedOnboarding: false,
  voicePackId: DEFAULT_VOICE_PACK_ID,
};

export const DEFAULT_SCHEDULE_OVERRIDE: ScheduleOverrideConfig = {
  respectChinaHolidays: true,
  manualRestDates: [],
  manualSchoolDates: [],
  vacationRange: null,
};

export const DEFAULT_STAR_LEDGER: StarLedger = {
  totalEarnedStars: 0,
  availableStars: 0,
  completedDaysCount: 0,
  onTimeDaysCount: 0,
  history: [],
};

export const DEFAULT_WISHES: WishItem[] = [
  { id: 'park', title: '周末一起去公园玩滑梯野餐', targetStars: 20, redeemedCount: 0 },
  { id: 'breakfast', title: '周末早晨自己选爱吃的早点', targetStars: 16, redeemedCount: 0 },
  { id: 'storytime', title: '睡前爸爸妈妈多讲一本绘本故事', targetStars: 12, redeemedCount: 0 },
];

const STORY_DATA: Array<[string, string]> = [
  ['五片落叶拼蝴蝶', '我放学回来啦，柚柚！今天我坐着黄色小校车到森林幼儿园，和小松鼠在院子里捡了五片形状不一样的落叶，拼成了一只展翅飞翔的小蝴蝶。老师夸我看得真仔细，我还把最漂亮的一片红叶夹进画册，带回来送给柚柚呢！'],
  ['音乐课的小铃铛', '柚柚你猜我今天在幼儿园干嘛啦？音乐课上，小刺猬敲小鼓，我摇着清脆的小铃铛，大家围成圆圈唱早安歌。刚开始小熊有点害羞不敢张嘴，我轻轻牵起它的手一起拍拍手，整个教室一下子就充满了笑声！'],
  ['小菜园的萝卜芽', '今天上午阳光暖洋洋的，我背着小水壶去幼儿园菜园浇水。哇，我上周种下的小萝卜居然冒出了两片嫩绿的小芽！我轻轻给小苗喝饱水，约好明天早上还要和柚柚准时出门，再来看看它长高了没有。'],
  ['香喷喷的南瓜饼干', '今天午点心时间，山羊老师端出了香喷喷的南瓜小饼干。我先去洗手池认认真真搓了泡泡把小爪洗干净，还帮小鸭子递了小餐盘。我自己动手安安静静吃点心，吃得可香啦！'],
  ['太阳雨后的小蜗牛', '今天森林幼儿园下了一阵温柔的太阳雨，雨一停，天上挂起了一道七彩大彩虹！我穿着小雨靴在水洼边看小蜗牛慢慢爬过石头，小蜗牛伸出触角晃了晃，好像在和准时上学的乖乖兔打招呼呢。'],
  ['胡萝卜印章开满花', '今天美术课上，我用胡萝卜印章蘸上橙色和绿色的颜料，在白纸上盖出了一大片开满花朵的小草地。不小心沾了一点颜料在小爪子上，我马上自己去洗漱台洗得干干净净，一点都没弄脏小背心！'],
  ['积木角的彩色钟楼', '今天幼儿园搭积木角可热闹啦！我和小狐狸分工合作，它搭底座、我搭高塔，搭出了一座能停小校车的彩色钟楼。放学收拾的时候，我们又把每一块积木按颜色送回了盒子里，柚柚是不是也要夸我呀？'],
  ['草坡上的蒲公英伞', '今天森林操场上吹起了暖风，兔老师带着我们玩蒲公英降落伞。我深深吸一口气轻轻一吹，白色的小绒毛飞过小木桥，落在了温暖的草坡上，明年那里一定也会开出黄色的小花！'],
  ['会立起来的房子绘本', '柚柚，今天我在幼儿园图书角发现了一本会翻出立体小房子的绘本！我安安静静坐在软垫上从第一页看到最后一页，还学会了怎么帮迷路的小蜜蜂找到回蜂巢的路，一放学就迫不及待想讲给你听啦。'],
  ['小月亮海苔饭团', '今天幼儿园举办小小厨师日，大家一起动手捏饭团。我把白白软软的米饭团成圆圆的小月亮形状，撒上海苔碎，一口咬下去又香又甜。真谢谢每天早上准时带我出门的柚柚呀！'],
  ['大树滑梯排队等小龟', '今天在大树滑梯旁边，我排着队等小乌龟慢慢爬上台阶，一点都没挤也没催。轮到我滑下来的时候，两只长耳朵在风里扑扇扑扇，像坐了一趟森林小飞船一样开心！'],
  ['自然角的蚕宝宝', '今天自然角里来了一只白白胖胖的小蚕宝宝，我屏住呼吸轻轻铺上新鲜的桑叶，听见蚕宝宝吃叶子发出沙沙沙的细小声音，就像春天的雨滴落在树叶上一样好听。'],
  ['彩色木珠穿手链', '今天我们在幼儿园练习穿绳小手工，我拿着木头大珠子，一颗红、一颗黄、一颗蓝，耐心地穿成了一串彩色手链。虽然第一颗穿歪了两次，但我没有着急，慢慢试第三次就成功啦！'],
  ['午睡叠被得月亮章', '今天午睡醒来后，我自己把小被子折成方方正正的豆腐块，还自己穿好了小布鞋。猫头鹰老师在我的早安卡上盖了一枚闪亮的小月亮印章，我开心得长耳朵都竖起来啦！'],
  ['橡树上的啄木鸟医生', '今天我们去后山小树林散步，听见树梢上传来笃笃笃的敲门声。抬头一看，原来是啄木鸟医生正在帮老橡树捉虫子呢！我轻轻挥了挥小爪子，没有大声吵到它工作。'],
  ['银杏叶旗子沙城堡', '今天沙池游戏时间，我和小河马一起用小桶装满湿润的沙子，扣出了一座有城门和小桥的沙子城堡，还在城堡顶上插了一片金黄的银杏叶当小旗子，真是太有成就感啦！'],
  ['早睡早起传声筒', '今天幼儿园玩传声筒游戏，小动物们排成一排说悄悄话。传到我长耳朵边的时候，原来口令是：每天早睡早起身体好！我一字不差地传给了下一位小伙伴，大家都鼓起掌来。'],
  ['松树香的大松果', '今天刮起了凉爽的微风，大家在草地上捡松果放到竹篮里，准备留给冬天的小松鼠当粮食。我找到了最大最圆的一颗松果，凑近闻一闻，还有一股淡淡的松树清香呢！'],
  ['暖台灯下的兔子手影', '今天在幼儿园的手影小剧场里，老师点亮温暖的小台灯，我竖起两只圆圆的长耳朵，在白幕布上投出一只活灵活现的大兔子影子，动动左耳、动动右耳，把大家都逗笑啦！'],
  ['分享会的骄傲好朋友', '今天幼儿园办开心分享会，每个小动物都讲了一件最得意的事。我大声又骄傲地告诉大家：我的好朋友柚柚每天早上都能自己穿衣服、刷牙洗脸，准时和我一起上幼儿园，是我最棒的小伙伴！'],
];

export const ADVENTURE_STORIES: Array<{
  index: number;
  title: string;
  audioKey: string;
  transcript: string;
}> = STORY_DATA.map(([title, transcript], i) => ({
  index: i,
  title,
  audioKey: `story_${String(i + 1).padStart(2, '0')}`,
  transcript,
}));
