import type {
  BreakfastVariantId,
  BreakfastVariantOption,
  BuiltInMusicId,
  BuiltInMusicTrack,
  BunnyCoatId,
  BunnyCoatOption,
  ChildProfile,
  EventDefinition,
  EventMusicConfig,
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

export const OUTFIT_VARIANTS: OutfitVariantOption[] = [
  {
    id: 'sunny_cardigan',
    label: '鹅黄暖阳小背心套',
    dressStageCaptions: [
      '豆豆兔凑近藤编小衣筐，拍拍叠得软软的鹅黄小背心…',
      '套上暖暖的鹅黄针织小背心啦，抖抖绒毛真合身！',
      '鹅黄小背心穿得整整齐齐，转个圈照照镜子～',
    ],
  },
  {
    id: 'mint_cardigan',
    label: '薄荷森系小背心套',
    dressStageCaptions: [
      '豆豆兔凑近藤编小衣筐，拍拍叠得软软的薄荷绿小背心…',
      '套上清新的薄荷绿针织小背心啦，抖抖绒毛真精神！',
      '薄荷绿小背心穿得清爽又合身，转个圈照照镜子～',
    ],
  },
  {
    id: 'sky_cardigan',
    label: '晴空云朵小背心套',
    dressStageCaptions: [
      '豆豆兔凑近藤编小衣筐，拍拍叠得软软的晴空蓝小背心…',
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
      '豆豆兔坐在小木桌旁，双手捧起香脆的胡萝卜闻了闻～',
      '咔嚓咔嚓咬着脆胡萝卜，专心一口一口吃真香！',
      '小碟子吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
  },
  {
    id: 'milk_toast',
    label: '红润甜苹果瓣配菜叶',
    breakfastStageCaptions: [
      '豆豆兔坐在小木桌旁，双手捧起红润的甜苹果瓣闻了闻～',
      '咔嚓咔嚓啃着甜苹果瓣，专心一口一口吃真香！',
      '苹果瓣吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
  },
  {
    id: 'milk_buns',
    label: '嫩绿鲜菜叶配小蔬果',
    breakfastStageCaptions: [
      '豆豆兔坐在小木桌旁，双手捧起水灵灵的嫩绿菜叶闻了闻～',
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
  if (event.isBuiltIn && event.id === 'dress') {
    const outfit = OUTFIT_VARIANTS.find((v) => v.id === outfitId) ?? OUTFIT_VARIANTS[0];
    return outfit.dressStageCaptions[stageIndex] ?? outfit.dressStageCaptions[0];
  }
  if (event.isBuiltIn && event.id === 'breakfast') {
    const breakfast = BREAKFAST_VARIANTS.find((v) => v.id === breakfastId) ?? BREAKFAST_VARIANTS[0];
    return breakfast.breakfastStageCaptions[stageIndex] ?? breakfast.breakfastStageCaptions[0];
  }
  return event.stageCaptions[stageIndex] ?? event.prompts.startText;
}

export const DEFAULT_WAKEUP_MUSIC_ID: BuiltInMusicId = 'kindergarten_wakeup';

export const BUILT_IN_MUSIC_TRACKS: BuiltInMusicTrack[] = [
  {
    id: 'kindergarten_wakeup',
    title: '幼儿园起床歌',
    fileName: 'kindergarten_wakeup.mp3',
  },
];

export const BUILT_IN_MUSIC_BY_ID: Record<BuiltInMusicId, BuiltInMusicTrack> = {
  kindergarten_wakeup: BUILT_IN_MUSIC_TRACKS[0],
};

export function getDefaultEventMusic(eventId: string, isBuiltIn: boolean): EventMusicConfig {
  if (isBuiltIn && eventId === 'wakeup') {
    return { kind: 'builtin', trackId: DEFAULT_WAKEUP_MUSIC_ID };
  }
  return { kind: 'none' };
}

export function getEventMusicTitle(music?: EventMusicConfig): string | null {
  if (!music || music.kind === 'none') return null;
  if (music.kind === 'builtin') {
    return BUILT_IN_MUSIC_BY_ID[music.trackId]?.title ?? '内置音乐';
  }
  const trimmed = music.fileName.trim();
  const withoutExt = trimmed.replace(/\.[^.]+$/, '').trim();
  return withoutExt || trimmed || '自定义音乐';
}

export const VOICE_PACKS: VoicePackOption[] = [
  {
    id: 'longpaopao',
    label: '龙泡泡 · 软糯卡通',
    description: '软糯可爱的 5 岁小动物卡通音，支持全套 184 条随机互动台词',
  },
  {
    id: 'zhiying',
    label: '知颖 · 软萌童声',
    description: '软萌清甜的童声陪伴，支持全套 184 条随机互动台词',
  },
  {
    id: 'xiaoxiao',
    label: '温柔女声',
    description: '温和亲切，像幼儿园老师轻轻陪伴（经典通用版）',
  },
  {
    id: 'xiaoyi',
    label: '活泼女声',
    description: '灵动甜美，讲探险故事更有起伏（经典通用版）',
  },
  {
    id: 'yunxia',
    label: '可爱童声',
    description: '活泼童声陪伴（经典通用版）',
  },
  {
    id: 'yunxi',
    label: '温暖男声',
    description: '温和阳光，像大哥哥或爸爸陪伴（经典通用版）',
  },
];

export const SYSTEM_AUDIO_KEYS = [
  'sys_sound_test',
  'sys_board_idle_ask',
  'sys_deadline_10m',
  'sys_deadline_5m',
  'sys_tight_schedule_cheer',
  'sys_overtime_gentle',
  'sys_toilet_8m_check',
  'sys_depart_ontime',
  'sys_depart_late',
] as const;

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
    stageCaptions: ['豆豆兔在软软的云朵圆窝里伸个大懒腰打哈欠…', '豆豆兔蓄力蹦起一个元气早安跳，精神满满啦！'],
    prompts: {
      startKey: 'wakeup_start',
      doneKey: 'wakeup_done',
      startText: '早上好呀，太阳出来啦！快走出房间拍拍我，叫醒豆豆兔起床吧。',
      doneText: '哇，你这么快就起床啦，豆豆兔也掀开小被子坐起来咯！',
    },
    music: { kind: 'builtin', trackId: DEFAULT_WAKEUP_MUSIC_ID },
    isBuiltIn: true,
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
      '豆豆兔凑近藤编小衣筐，拍拍叠得软软的鹅黄小背心…',
      '套上暖暖的鹅黄针织小背心啦，抖抖绒毛真合身！',
      '鹅黄小背心穿得整整齐齐，转个圈照照镜子～',
    ],
    prompts: {
      startKey: 'dress_start',
      midKey: 'dress_mid',
      lastMinKey: 'dress_last',
      doneKey: 'dress_done',
      startText: '现在我们一起换衣服吧，豆豆兔也把小裤子和上衣拿出来啦。',
      midText: '豆豆兔穿好小裤子啦，开始套上衣咯，你穿到哪一步啦？',
      lastMinText: '还剩最后一分钟，看看袜子和衣领整理好了吗？',
      doneText: '衣服穿得真精神！豆豆兔也穿得整整齐齐啦。',
    },
    music: { kind: 'none' },
    isBuiltIn: true,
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
    stageCaptions: ['豆豆兔在矮木洗漱台旁，双爪交替揉揉小脸冒泡泡…', '把长耳朵轻轻拢下来理顺绒毛，干净又闪亮～'],
    prompts: {
      startKey: 'wash_start',
      midKey: 'wash_mid',
      lastMinKey: 'wash_last',
      doneKey: 'wash_done',
      startText: '我们去洗漱台刷牙洗脸吧，把小牙齿刷得白白的。',
      midText: '豆豆兔刷完牙开始漱口洗小脸啦，你也记得把泡沫冲干净哦。',
      lastMinText: '还有一分钟，拿小毛巾把脸蛋和小手擦干吧。',
      doneText: '脸蛋亮晶晶、牙齿白又香，真干净呀！',
    },
    music: { kind: 'none' },
    isBuiltIn: true,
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
    stageCaptions: ['豆豆兔乖乖坐在小马桶上慢慢想事情，不着急慢慢来～', '盖好小马桶盖，搓出香香的肥皂泡泡把小爪洗干净！'],
    prompts: {
      startKey: 'toilet_start',
      doneKey: 'toilet_done',
      startText: '不着急慢慢来，豆豆兔也乖乖坐着安安静静陪着你。',
      doneText: '冲冲水，再搓搓肥皂泡泡把小手洗干净，做得真好！',
    },
    music: { kind: 'none' },
    isBuiltIn: true,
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
      '豆豆兔坐在小木桌旁，双手捧起香脆的胡萝卜闻了闻～',
      '咔嚓咔嚓咬着脆胡萝卜，专心一口一口吃真香！',
      '小碟子吃得干干净净啦，抬起小爪擦擦嘴巴～',
    ],
    prompts: {
      startKey: 'breakfast_start',
      midKey: 'breakfast_mid',
      lastMinKey: 'breakfast_last',
      doneKey: 'breakfast_done',
      startText: '开饭啦，坐下来安安静静吃早点吧，豆豆兔也双手捧好脆甜蔬果咯。',
      midText: '豆豆兔已经吃掉半碗早点啦，专心一口一口吃真香呀。',
      lastMinText: '早点还剩最后一分钟啦，吃完最后几口拿纸巾擦擦小嘴巴吧。',
      doneText: '小肚子吃得饱饱的，今天一整天都有力气啦！',
    },
    music: { kind: 'none' },
    isBuiltIn: true,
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
    stageCaptions: ['门口小地垫摆好了同色小布鞋，豆豆兔整理齐整等着出发…', '小长凳上放好同色书包和水壶，戴上同色小布帽准备上校车咯！'],
    prompts: {
      startKey: 'shoes_start',
      lastMinKey: 'shoes_last',
      doneKey: 'shoes_done',
      startText: '最后一关啦，去门口穿上鞋子、背好小书包，看看小水壶带齐了吗？',
      lastMinText: '还剩一分钟就要出发咯，背好小书包来拍拍我出发吧！',
      doneText: '小书包小水壶都带齐啦，我们开心去上幼儿园咯！',
      checklistNote: '小书包、小水壶今天带齐了吗？',
    },
    music: { kind: 'none' },
    isBuiltIn: true,
  },
];

export const DEFAULT_MORNING_FLOW: FlowDefinition = {
  id: 'morning',
  title: '早起上学',
  startClock: '08:00',
  deadlineClock: '08:30',
  morningWindowStartClock: '05:30',
  morningWindowEndClock: '10:30',
  storyWindowStartClock: '16:30',
  storyWindowEndClock: '19:30',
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

export const DEFAULT_PROFILE: ChildProfile = {
  childNickname: '宝贝',
  bunnyName: '豆豆兔',
  bunnyCoatId: DEFAULT_BUNNY_COAT_ID,
  hasCompletedOnboarding: false,
  hasConfirmedSoundTest: false,
  nicknameAudioId: null,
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
  { id: 'park', title: '周末一起去公园玩滑梯野餐', targetStars: 10, redeemedCount: 0, lastRedeemedAt: null },
  { id: 'breakfast', title: '周末早晨自己选爱吃的早点', targetStars: 8, redeemedCount: 0, lastRedeemedAt: null },
  { id: 'storytime', title: '睡前爸爸妈妈多讲一本绘本故事', targetStars: 6, redeemedCount: 0, lastRedeemedAt: null },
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
