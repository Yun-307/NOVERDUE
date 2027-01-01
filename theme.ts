import type { ProductStatus } from './src/productExpiry';
import { daysUntilDate } from './src/productExpiry';

export type Tab = 'dashboard' | 'products' | 'stats' | 'records' | 'profile';
export type Tone = 'cream' | 'melon' | 'pink' | 'yellow' | 'lilac' | 'sky' | 'peach';
export type TempKey = 'cold' | 'cool' | 'warm' | 'hot';

export interface Product {
  id: string;
  brand: string;
  name: string;
  category: string;
  price?: number | null;
  tone?: '暖色調' | '冷色調';
  zone: string;
  /** 舊版相容欄位：已完成雙效期設定後，保存實際到期日。 */
  expiry: string;
  unopenedExpiry?: string;
  paoMonths?: number | null;
  openedAt?: string;
  openedExpiry?: string;
  effectiveExpiry?: string;
  photo: string;
  notes: string;
  status: ProductStatus;
  collections: string[];
  liked: boolean;
  rating?: number;
  review?: string;
  createdAt: string;
}

export interface CommunityPost {
  id: string;
  timestamp: string;
  anonName: string;
  persona: string;
  brand: string;
  name: string;
  category: string;
  price?: number | null;
  rating: number;
  tags: string[];
  text: string;
  likes: number;
  /** 發文當下的匿名等級快照；舊資料不補造。 */
  level?: number | null;
}

export const PX = 0;

export const HEISEI = {
  colors: {
    // 淺色底色區（乾淨、明亮、溫潤）
    bg: '#FAF6F0',        // 極淺燕麥奶白（主背景）
    bgMid: '#F5EFE6',     // 淺暖米層次
    bgSoft: '#FFFFFF',    // 純白卡片/彈窗
    dock: '#FFFFFF',      // 底部導覽列
    glass: '#F3ECE2',     // 輸入框底色
    glassBlue: '#EDE4D7', // 未選中標籤底色

    // 深色按鈕與強調區（濃郁深焙咖啡棕）
    border: '#E6DBD0',    // 極淺奶茶細線
    text: '#2E1E14',      // 深咖啡主文字
    textMuted: '#8A7360', // 溫和灰棕副文字
    ink: '#3E2718',       // 濃郁深焙棕（主按鈕/選中標籤/進度條）
    danger: '#9E4229',    // 深磚紅（到期提醒）

    // 卡片淺色階層（與深色按鈕徹底分開）
    cream: '#FFFFFF',
    melon: '#F7F1E8',
    pink: '#F9F2EA',
    yellow: '#3E2718',    // 主要按鈕同步為深焙棕
    lilac: '#F6F0E7',
    sky: '#F5EEE4',
    peach: '#F8F1E8'
  },
  radius: {
    lg: 14,
    pill: 16
  },
  shadow: {
    shadowColor: '#3E2718',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2
  }
};

export const TONE_BG: Record<Tone, string> = {
  cream: '#FFFFFF',
  melon: '#FAF5EE',
  pink: '#FBF6F0',
  yellow: '#F8F2EA',
  lilac: '#FAF4EC',
  sky: '#F7F1E8',
  peach: '#FAF5ED'
};

export const CAT_TONES: Tone[] = ['cream', 'melon', 'pink', 'lilac', 'sky', 'peach'];
export const DEFAULT_CATEGORIES = ['口紅', '粉底液', '腮紅', '眼影盤', '保養品', '防曬'];
export const PERSONA_OPTIONS = ['混肌', '乾肌', '油肌', '敏感肌', '中性肌'];
export const REVIEW_TAGS = ['顯色度佳', '持妝不暗沉', '輕薄服貼', '滋潤不乾', '高CP值', '回購必收', '包裝可愛', '雷品避開'];

export const COMMUNITY_API_URL =
  'https://script.google.com/macros/s/AKfycbw1vhOcr6YO_UwRgKE6e5gi99cnM2QmhKAn5ZC6-jMasJILZukmAJ5NAKHdYUOkGvR98w/exec';

export const getTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const getDaysLeft = (expiry: string) => daysUntilDate(expiry);
export type ThemeMode = 'warm' | 'dark';

export type AppTheme = {
  mode: ThemeMode;
  bg: string;
  surface: string;
  inputBg: string;
  text: string;
  sub: string;
  border: string;
  link: string;
  blue: string;
  heart: string;
  btnBg: string;
  btnText: string;
  starOff: string;
  navBg: string;
};

export const APP_THEMES: Record<ThemeMode, AppTheme> = {
  // 預設：暖黃極簡 IG 風
  warm: {
    mode: 'warm',
    bg: HEISEI.colors.bg,
    surface: '#F5EFE6',
    inputBg: '#EFE8DC',
    text: HEISEI.colors.text,
    sub: HEISEI.colors.textMuted,
    border: '#E5DCCD',
    link: '#5C4A3B',
    blue: '#8C6E54',
    heart: '#E05263',
    btnBg: HEISEI.colors.ink,
    btnText: '#FFFFFF',
    starOff: '#DCD2C3',
    navBg: HEISEI.colors.bg,
  },
  // 深色：純黑極簡 IG 風
  dark: {
    mode: 'dark',
    bg: '#000000',
    surface: '#121212',
    inputBg: '#262626',
    text: '#F5F5F5',
    sub: '#A8A8A8',
    border: '#262626',
    link: '#E0F1FF',
    blue: '#0095F6',
    heart: '#FF3040',
    btnBg: '#F5F5F5',
    btnText: '#000000',
    starOff: '#363636',
    navBg: '#000000',
  },
};