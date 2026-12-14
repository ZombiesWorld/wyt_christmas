/**
 * 「王玉婷」专属星河主题配置
 * 如需调整名字、开场寄语、烟花文字或抓流星悄悄话，只需编辑此文件即可全站同步。
 */

export const TARGET_NAME = '王玉婷';
export const METEOR_CHARS = Array.from(TARGET_NAME);

export const DEFAULT_GREETING = `For ${TARGET_NAME}`;
export const DEFAULT_FIREWORK_NAME = TARGET_NAME;
export const DEFAULT_FIREWORK_TEXT = '岁岁常欢愉';

export const DEFAULT_BLESSING = {
  to: `TO: 亲爱的${TARGET_NAME}`,
  lines: [
    '北河双星在冬夜并肩闪耀，',
    '每道流星都写着你的名字。',
    '愿世间所有温柔奔你而来，',
    '岁岁常欢愉，万事皆胜意！',
  ],
};

/** 双子座（Gemini · ♊）专属浪漫星语：点亮夜空双子座星图时依次展示 */
export const GEMINI_STAR_NOTES = [
  `♊ 双子座守护星已点亮！北河二与北河三在亿万光年外并肩闪耀，就像我和${TARGET_NAME} ✨`,
  `双子座的女孩藏着两倍的灵动与可爱，而我准备了两倍的温柔与偏爱送给${TARGET_NAME} ♥`,
  '风象星座向往自由与星辰，愿你永远像风一样自在，而我永远是你安心停靠的港湾 ♊',
  `古灵精怪是你，温柔闪耀也是你——${TARGET_NAME}，你把双子座最迷人的一面都占全啦 ✨`,
  '北河二是清澈星光，北河三是炽热爱意，两颗孪生星合在一起，就是写给你的浪漫宇宙 ♊',
  `星辰流转、四季更迭，双子座的守护星会一直在夜空替我照亮${TARGET_NAME}的每一个梦 🌙`,
];

export const WISH_NOTES = [
  `抓到一颗流星！${TARGET_NAME}，今天也要开开心心、没有烦恼呀 ✨`,
  `银河有千万颗星星，但我眼里最亮的那一颗叫${TARGET_NAME}。`,
  '悄悄许个愿：以后每个冬天，都能和你一起看星光与烟花。',
  `风很温柔，星光很浪漫，但都不及身边的${TARGET_NAME}万分之一。`,
  '把所有好运折进流星里送给你，愿你眼底总有笑意，心底总有星河。',
  '小秘密：点一下树顶那颗最亮的五角星，还藏着一份心动惊喜哦 ✦',
  `山野万里，你是我藏在微风与星辰里的欢喜，${TARGET_NAME}。`,
  '试试长按屏幕不动再松手，把一整片粉金爱心星火送给你 ♥',
  '愿你走过的每一条路都繁花似锦，遇到的每一个明天都如你所愿。',
  '这片星河只为你旋转，每一道划过夜空的流星都写着你的名字。',
  `想把世间最甜的糖和最亮的星，全都悄悄塞进${TARGET_NAME}的口袋里。`,
  `✨ 全部星愿集齐！${TARGET_NAME}，谢谢你出现在我的生命里，往后余生请多指教 ♥`,
];

/** 初始预置的 3 盏 3D 许愿孔明灯（打开页面就能在夜空中看到它们缓缓飘荡） */
export const DEFAULT_LANTERNS = [
  {
    id: 'preset-lantern-1',
    text: `愿${TARGET_NAME}永远眼里有光、心中有爱`,
    author: '星河守望者',
    preset: true,
  },
  {
    id: 'preset-lantern-2',
    text: '岁岁年年，每个冬天都想陪你一起看雪',
    author: '星河守望者',
    preset: true,
  },
  {
    id: 'preset-lantern-3',
    text: `把全宇宙最温柔的好运都送给${TARGET_NAME} ✨`,
    author: '星河守望者',
    preset: true,
  },
];

/** 「王玉婷专属」星河盲盒特权兑换券（SSR 璀璨金 / SR 玫瑰粉 / R 星光紫） */
export const GACHA_CARDS = [
  {
    id: 'ssr-gemini-double-love',
    rarity: 'SSR',
    icon: '♊',
    title: '双子座限定·双倍偏爱星运卡',
    subtitle: 'GEMINI TWIN STAR EDITION',
    desc: `献给独一无二的双子座女孩${TARGET_NAME}：所有拥抱、礼物、耐心与浪漫特权，全部自动升级为双倍份量 ✨`,
  },
  {
    id: 'ssr-any-wish',
    rarity: 'SSR',
    icon: '👑',
    title: '无条件愿望兑现券',
    subtitle: 'ALL-ACCESS WISH PASS',
    desc: `凭此券可向我提出任意一个心愿，无论大小，只要是我能做到的都为${TARGET_NAME}全力实现 ✨`,
  },
  {
    id: 'ssr-trip',
    rarity: 'SSR',
    icon: '✈️',
    title: '说走就走的浪漫旅行券',
    subtitle: 'STARLIGHT JOURNEY',
    desc: `选一个${TARGET_NAME}最想去的城市或海边，攻略、拍照、背包全包，一起去吹晚风吧！`,
  },
  {
    id: 'sr-milktea',
    rarity: 'SR',
    icon: '🧋',
    title: '随时召唤奶茶甜品券',
    subtitle: 'SWEET DELIVERY',
    desc: '不限时间地点，想喝奶茶、吃蛋糕或草莓冰激凌时随时出示，立刻安排投喂！',
  },
  {
    id: 'sr-forgive',
    rarity: 'SR',
    icon: '💌',
    title: '一秒哄好 & 永远偏爱卡',
    subtitle: 'INSTANT HUG PASS',
    desc: '心情不好或者我惹你不开心时立刻亮出此卡，立刻认错、大大的拥抱加无条件哄好 ♥',
  },
  {
    id: 'sr-movie',
    rarity: 'SR',
    icon: '🎬',
    title: '专属私人影院约会券',
    subtitle: 'COZY MOVIE NIGHT',
    desc: `由${TARGET_NAME}全权挑片，配齐最爱零食与爆米花，靠在一起安心看完一整晚。`,
  },
  {
    id: 'sr-dinner',
    rarity: 'SR',
    icon: '🍽️',
    title: '心动大餐任意挑券',
    subtitle: 'CANDLELIGHT DINNER',
    desc: '火锅、烤肉、日料还是漂亮西餐？今晚菜单全听王玉婷指挥，开心吃饱最重要！',
  },
  {
    id: 'sr-photo',
    rarity: 'SR',
    icon: '📸',
    title: '专属耐拍摄影师特权券',
    subtitle: 'PERSONAL PHOTOGRAPHER',
    desc: '全程耐心找角度、连拍百张直到你满意，顺带包揽修图和夸夸服务 100 分！',
  },
  {
    id: 'r-massage',
    rarity: 'R',
    icon: '💆‍♀️',
    title: '肩颈放松按摩 15 分钟券',
    subtitle: 'RELAX TIME',
    desc: '累了一天的时候使用，提供温柔不敷衍的专属揉肩捏背服务，消除一切疲惫。',
  },
  {
    id: 'r-supper',
    rarity: 'R',
    icon: '🍢',
    title: '深夜暖心夜宵外送券',
    subtitle: 'MIDNIGHT SNACK',
    desc: '晚上突然嘴馋？无论是烧烤、小龙虾还是热汤面，立刻给你安排到位！',
  },
  {
    id: 'r-flower',
    rarity: 'R',
    icon: '💐',
    title: '突如其来的一束花券',
    subtitle: 'BLOOMING SURPRISE',
    desc: `不需要等什么特别节日，只要${TARGET_NAME}想要，随时为你捧来一束鲜花。`,
  },
  {
    id: 'r-goodnight',
    rarity: 'R',
    icon: '🌙',
    title: '连麦晚安故事陪睡券',
    subtitle: 'STARRY GOODNIGHT',
    desc: '今晚陪你聊天讲故事、听你碎碎念，直到你安心入睡再轻轻说晚安。',
  },
  {
    id: 'r-praise',
    rarity: 'R',
    icon: '🌟',
    title: '花式夸夸能量补给券',
    subtitle: 'DAILY COMPLIMENT',
    desc: `触发连续 10 句不重样的真心夸赞——提醒${TARGET_NAME}，你一直都是闪闪发光的女孩！`,
  },
];

/** 星空八音盒 8 键自然音阶与跟弹旋律 */
export const PIANO_NOTES = [
  { key: 'A', label: '1', solfege: 'Do', freq: 523.25, color: '#ff8fb8' },
  { key: 'S', label: '2', solfege: 'Re', freq: 587.33, color: '#ffa998' },
  { key: 'D', label: '3', solfege: 'Mi', freq: 659.25, color: '#ffd185' },
  { key: 'F', label: '4', solfege: 'Fa', freq: 698.46, color: '#f7ea94' },
  { key: 'G', label: '5', solfege: 'Sol', freq: 783.99, color: '#9ee8ff' },
  { key: 'H', label: '6', solfege: 'La', freq: 880.0, color: '#a8b8ff' },
  { key: 'J', label: '7', solfege: 'Si', freq: 987.77, color: '#d4a6ff' },
  { key: 'K', label: 'i', solfege: 'Do+', freq: 1046.5, color: '#ffb8e2' },
];

export const PIANO_MELODIES = [
  {
    id: 'twinkle',
    name: '✨ 小星星',
    notes: [0, 0, 4, 4, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0],
    rewardText: `你亲手点亮了整片星空！这首小星星和满天流星雨送给${TARGET_NAME} ✨`,
  },
  {
    id: 'starlightLove',
    name: '💖 星河恋曲',
    notes: [2, 4, 5, 4, 2, 0, 1, 2, 4, 7, 6, 5, 4, 2],
    rewardText: `太好听了！整棵星河树都在为${TARGET_NAME}的旋律欢呼闪耀 ♥`,
  },
];
