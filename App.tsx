import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AuthSession from 'expo-auth-session';
WebBrowser.maybeCompleteAuthSession();
import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, ref, onValue, set } from 'firebase/database';

import {
  APP_THEMES,
  AppTheme,
  COMMUNITY_API_URL,
  CommunityPost,
  DEFAULT_CATEGORIES,
  getDaysLeft,
  getTodayStr,
  HEISEI,
  Product,
  Tab,
  ThemeMode,
} from './theme';
import {
  CandyButton,
  CenterModal,
  HeiseiBackdrop,
  NavGlyph,
  PixelBox,
  SheetModal,
} from './components/HeiseiUI';
import { OnboardingModal } from './components/OnboardingModal';

import { DashboardScreen } from './screens/DashboardScreen';
import { ProductsScreen } from './screens/ProductsScreen';
import { BadgeItem, StatsScreen } from './screens/StatsScreen';
import { RecordsScreen } from './screens/RecordsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { FavoritesScreen } from './screens/FavoritesScreen';
import LoadingScreen from './components/LoadingScreen';
import { formatPrice, normalizePrice, parsePriceInput } from './src/pricing';

type AppProduct = Product & { useCount?: number };
type ModalType = 'none' | 'productForm' | 'addCat' | 'expiry';

// ================= Firebase 智慧收納盒設定 =================
const LAST_SYNCED_CYCLES_KEY = 'NOVERDUE_BOX_SYNCED_CYCLES_V1';
const firebaseConfig = {
  apiKey: 'AIzaSyDpHdAnfcEkRnFZ-h2frqOy2ERCY5e2L9M',
  authDomain: 'project-12428-d41b9.firebaseapp.com',
  databaseURL: 'https://project-12428-d41b9-default-rtdb.firebaseio.com',
  projectId: 'project-12428',
  storageBucket: 'project-12428-d41b9.firebasestorage.app',
  messagingSenderId: '869399173572',
  appId: '1:869399173572:web:bfdd483b16eeb823906c91',
};
const firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
const rtdb = getDatabase(firebaseApp);

const getYesterdayStr = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatDateStr = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

const normalizeZone = (zoneStr?: string): string => {
  const s = String(zoneStr || '').trim().toUpperCase();
  if (/^[A-T]區?$/.test(s)) return `${s.charCodeAt(0) - 64}區`;
  const num = parseInt(s.replace(/\D/g, ''), 10);
  return num >= 1 && num <= 20 ? `${num}區` : '無';
};
const isProductExpired = (p: AppProduct) => (p.expiry ? getDaysLeft(p.expiry) < 0 : false);

const pruneUsageLogs = (logs: Record<string, string[]>) => {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  const cutoffStr = `${cutoff.getFullYear()}-${String(cutoff.getMonth() + 1).padStart(2, '0')}-${String(cutoff.getDate()).padStart(2, '0')}`;
  const next: Record<string, string[]> = {};
  Object.keys(logs).forEach((dateKey) => {
    if (dateKey >= cutoffStr && Array.isArray(logs[dateKey])) next[dateKey] = logs[dateKey];
  });
  return next;
};

const blankProduct = (cat = '口紅'): Omit<AppProduct, 'id' | 'createdAt'> => ({
  brand: '',
  name: '',
  category: cat,
  zone: '1區',
  expiry: '',
  photo: '',
  notes: '',
  status: 'using',
  collections: ['日常必備'],
  liked: false,
  useCount: 0,
});

const FlatTabs = <T extends string>({
  items,
  current,
  onChange,
  T,
  centered = false,
}: {
  items: readonly [T, string][];
  centered?: boolean;
  current: T;
  onChange: (v: T) => void;
  T: AppTheme;
}) => {
  // Android 上水平 ScrollView 的 flex:1 不一定限制內容寬度；
  // 明確扣除兩側留白及右側兩顆固定按鈕，避免文字畫到愛心下方。
  const { width } = useWindowDimensions();
  const tabViewportWidth = centered
    ? Math.max(100, width - 32) // 首頁以整個螢幕的水平中心為準，不扣右側按鈕
    : Math.max(100, width - 32 - 84 - 12);
  return (
  <ScrollView
    horizontal
    showsHorizontalScrollIndicator={false}
    style={[s.flatTabScroll, { width: tabViewportWidth, maxWidth: tabViewportWidth }, centered && { marginRight: 0 }]}
    contentContainerStyle={[s.flatTabRow, centered && { minWidth: tabViewportWidth, justifyContent: 'center', paddingRight: 0 }]}
    keyboardShouldPersistTaps="handled"
  >
    {items.map(([id, lbl]) => {
      const active = current === id;
      return (
        <Pressable key={id} onPress={() => onChange(id)} style={s.flatTabItem}>
          <Text style={[s.flatTabTxt, { color: T.sub }, active && [s.flatTabTxtActive, { color: T.text }]]}>
            {lbl}
          </Text>
          {active && <View style={[s.flatTabIndicator, { backgroundColor: T.text }]} />}
        </Pressable>
      );
    })}
  </ScrollView>
  );
};

const PlusButton = ({ onPress, color }: { onPress: () => void; color: string }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [s.plusBtn, pressed && { opacity: 0.6 }]}>
    <Svg width={28} height={28} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth={1.8} />
      <Path d="M12 8v8M8 12h8" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  </Pressable>
);

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>('warm');
  const T: AppTheme = APP_THEMES[themeMode];

  // 啟動畫面：保留同學的貓咪進度條，完成後進入原本主畫面。
  const [showSplash, setShowSplash] = useState(true);
  const [splashProgress, setSplashProgress] = useState(0);
  const [splashFinished, setSplashFinished] = useState(false);

  useEffect(() => {
    const start = Date.now();
    const duration = 2200;
    const interval = setInterval(() => {
      setSplashProgress(Math.min(100, Math.round(((Date.now() - start) / duration) * 100)));
    }, 80);
    const timer = setTimeout(() => {
      clearInterval(interval);
      setSplashProgress(100);
      setSplashFinished(true);
    }, duration);
    return () => {
      clearInterval(interval);
      clearTimeout(timer);
    };
  }, []);

  // 啟動時讀取上次儲存的主題風格
  useEffect(() => {
    AsyncStorage.getItem('app_theme_mode')
      .then((saved) => {
        if (saved === 'warm' || saved === 'dark') {
          setThemeMode(saved);
        }
      })
      .catch(() => {});
  }, []);

  const toggleThemeMode = (nextMode: ThemeMode) => {
    setThemeMode(nextMode);
    AsyncStorage.setItem('app_theme_mode', nextMode).catch(() => {});
  };

  const [isLoaded, setIsLoaded] = useState(false);
  const [products, setProducts] = useState<AppProduct[]>([]);
  const [usageLogs, setUsageLogs] = useState<Record<string, string[]>>({});
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [collections, setCollections] = useState<string[]>(['全部', '日常必備', '底妝精選', '晚間修護']);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [showProfileWifi, setShowProfileWifi] = useState(false);
  const [sub, setSub] = useState<{
    home: 'community' | 'recommend';
    prod: 'all' | 'finished' | 'expiring' | 'collections';
    rec: 'mine' | 'badges' | 'charts';
  }>({ home: 'community', prod: 'all', rec: 'mine' });

  const [modal, setModal] = useState<ModalType>('none');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false);
  const [form, setForm] = useState(blankProduct());
  const [priceInput, setPriceInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newCol, setNewCol] = useState('');
  const [detailId, setDetailId] = useState<string | null>(null);
  const [selectedExpiryIds, setSelectedExpiryIds] = useState<string[]>([]);
  const [hasSeenExpiry, setHasSeenExpiry] = useState(false);
  const [activeCat, setActiveCat] = useState('全部');

  // 管理頁 / 分類編輯頁返回記憶
  const [showManagePage, setShowManagePage] = useState(false);
  const [showCatEditPage, setShowCatEditPage] = useState(false);
  const [returnToManage, setReturnToManage] = useState(false);
  const [returnToCatEdit, setReturnToCatEdit] = useState(false);

  // 日曆選擇器狀態
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calMode, setCalMode] = useState<'day' | 'year' | 'month'>('day');
  const [calCursor, setCalCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const yearOptions = useMemo(() => {
    const startYear = Math.min(2020, calCursor.year - 4);
    const endYear = Math.max(new Date().getFullYear() + 10, calCursor.year + 6);
    const list: number[] = [];
    for (let y = startYear; y <= endYear; y++) list.push(y);
    return list;
  }, [calCursor.year]);

  const calendarCells = useMemo(() => {
    const { year, month } = calCursor;
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (number | null)[] = Array(firstDay).fill(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [calCursor]);

  const openDatePicker = () => {
    const base =
      form.expiry && /^\d{4}-\d{2}-\d{2}$/.test(form.expiry)
        ? new Date(`${form.expiry}T00:00:00`)
        : new Date();
    setCalCursor({ year: base.getFullYear(), month: base.getMonth() });
    setCalMode('day');
    setShowDatePicker(true);
  };

  const detail = useMemo(() => products.find((p) => p.id === detailId) || null, [products, detailId]);
  const [reviewTarget, setReviewTarget] = useState<AppProduct | null>(null);
  const [localReview, setLocalReview] = useState({ rating: 5, text: '' });

  const [bonus, setBonus] = useState(0);
  const [lastCheckInDate, setLastCheckInDate] = useState('');
  const [usedExpKeys, setUsedExpKeys] = useState<string[]>([]);
  const [streak, setStreak] = useState(1);

  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef<any>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2400);
  };

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [myPostIds, setMyPostIds] = useState<string[]>([]);
  const [commLoading, setCommLoading] = useState(false);

  const [auth, setAuth] = useState({
    logged: false,
    isReg: false,
    name: '',
    email: '',
    pass: '',
    api: 'https://noverdue-api.onrender.com',
    showApi: false,
  });

  const [googleReq, googleRes, promptGoogleAsync] = Google.useAuthRequest({
    androidClientId: '109303327543-q55r57elj9hlr30g8u9bffjdq4nv3fj8.apps.googleusercontent.com',
    redirectUri: AuthSession.makeRedirectUri({
      scheme: 'net.noverdue.app',
    }),
  });

  useEffect(() => {
    if (googleRes?.type === 'success') {
      const idToken = googleRes.authentication?.idToken;
      if (idToken) fetchGoogleUserInfo(idToken);
    }
  }, [googleRes]);

  const fetchGoogleUserInfo = async (token: string) => {
    try {
      const res = await fetch('https://noverdue-render-api.onrender.com/api/auth/google', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (data.success) {
        setProducts([]);
        setAuth(a => ({
          ...a,
          logged: true,
          email: data.user.email,
          name: data.user.name || data.user.email.split('@')[0],
        }));
        loadFromBackend(data.user.email);
      }
    } catch {
      Alert.alert('登入失敗', '無法取得 Google 帳號資料，請稍後再試');
    }
  };

  const loadFromBackend = async (targetEmail: string) => {
    try {
      const res = await fetch(
        `${auth.api.replace(/\/$/, '')}/api/data?email=${encodeURIComponent(targetEmail.trim())}`
      );
      const d = await res.json();
      if (d.success && Array.isArray(d.products)) {
        setProducts(d.products);
      }
    } catch {
      // 若後端尚未開通讀取 API，則靜默使用該帳號的本機快取
    }
  };

  const lastAccount = useRef('');
  useEffect(() => {
    const account = auth.logged ? auth.email.trim().toLowerCase() : '';
    if (lastAccount.current && lastAccount.current !== account) setProducts([]);
    lastAccount.current = account;
  }, [auth.logged, auth.email]);
  const storageKey = auth.logged && auth.email ? `NOVERDUE_DATA_${auth.email.trim().toLowerCase()}` : 'NOVERDUE_DATA_GUEST';
  const [wifiForm, setWifiForm] = useState({ ssid: '', password: '' });
  const [wifiUpdating, setWifiUpdating] = useState(false);
  const [wifiStatusText, setWifiStatusText] = useState('輸入 2.4GHz Wi-Fi 帳密以遠端切換收納盒網路');

  const checked = lastCheckInDate === getTodayStr();
  const todayStr = getTodayStr();

  // 左右滑動切換子分頁手勢
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const swipeResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 25 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 25 && Math.abs(g.dx) > Math.abs(g.dy) * 1.8,
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) < 35) return;
        const dir = g.dx < 0 ? 1 : -1;
        setSub((prev) => {
         const cur = tabRef.current;
          if (cur === 'dashboard') {
            const list: ('community' | 'recommend')[] = ['community', 'recommend'];
            return { ...prev, home: list[Math.max(0, Math.min(list.length - 1, list.indexOf(prev.home) + dir))] };
          }
          if (cur === 'products') {
            const list: ('all' | 'finished' | 'expiring' | 'collections')[] = ['all', 'finished', 'expiring', 'collections'];
            return { ...prev, prod: list[Math.max(0, Math.min(list.length - 1, list.indexOf(prev.prod) + dir))] };
          }
          if (cur === 'records') {
            const list: ('mine' | 'badges' | 'charts')[] = ['mine', 'badges', 'charts'];
            return { ...prev, rec: list[Math.max(0, Math.min(list.length - 1, list.indexOf(prev.rec) + dir))] };
          }
          return prev;
        });
      },
    })
  ).current;

  // 讀取本機資料
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem('NOVERDUE_DATA_GUEST');
        if (!raw) return setShowOnboarding(true);
        const d = JSON.parse(raw);
        if (Array.isArray(d.products)) setProducts(d.products);
        if (d.usageLogs && typeof d.usageLogs === 'object') setUsageLogs(pruneUsageLogs(d.usageLogs));
        if (Array.isArray(d.collections)) setCollections(d.collections);
        if (Array.isArray(d.categories) && d.categories.length) setCategories(d.categories);
        if (typeof d.bonus === 'number') setBonus(d.bonus);
        if (typeof d.lastCheckInDate === 'string') setLastCheckInDate(d.lastCheckInDate);
        if (typeof d.streak === 'number') setStreak(d.streak);
        if (Array.isArray(d.likedPostIds)) setLikedPostIds(d.likedPostIds);
        if (Array.isArray(d.myPostIds)) setMyPostIds(d.myPostIds);
        if (Array.isArray(d.usedExpKeys)) setUsedExpKeys(d.usedExpKeys);
        if (d.hasSeenOnboarding) setHasSeenOnboarding(true);
        else setShowOnboarding(true);
      } catch {
        setShowOnboarding(true);
      } finally {
        setIsLoaded(true);
      }
    })();
  }, []);

  // 儲存本機資料
  useEffect(() => {
    if (!isLoaded) return;
    AsyncStorage.setItem(
      storageKey,
      JSON.stringify({
        products,
        usageLogs,
        collections,
        categories,
        bonus,
        lastCheckInDate,
        streak,
        likedPostIds,
        myPostIds,
        usedExpKeys,
        hasSeenOnboarding,
      })
    ).catch(() => {});
  }, [
    isLoaded,
    storageKey,
    products,
    usageLogs,
    collections,
    categories,
    bonus,
    lastCheckInDate,
    streak,
    likedPostIds,
    myPostIds,
    usedExpKeys,
    hasSeenOnboarding,
  ]);

  const productsRef = useRef(products);
  const usedExpKeysRef = useRef(usedExpKeys);
  const authRef = useRef(auth);
  useEffect(() => { productsRef.current = products; }, [products]);
  useEffect(() => { usedExpKeysRef.current = usedExpKeys; }, [usedExpKeys]);
  useEffect(() => { authRef.current = auth; }, [auth]);

  // Firebase Realtime Database 智慧收納盒即時監聽
  useEffect(() => {
    if (!isLoaded) return;
    const boxRef = ref(rtdb, '/');
    const unsubscribe = onValue(
      boxRef,
      async (snapshot) => {
        const rawData = snapshot.val();
        if (!rawData || typeof rawData !== 'object') return;
        const zonesSource = rawData.cabinet || rawData.zones || rawData.box || rawData;
        const rawSynced = await AsyncStorage.getItem(LAST_SYNCED_CYCLES_KEY);
        const syncedMap: Record<string, boolean | number> = rawSynced ? JSON.parse(rawSynced) : {};
        let syncedMapChanged = false;
        const pendingUpdates: { productId: string; diff: number; zoneKey: string }[] = [];

        for (let i = 1; i <= 20; i++) {
          const node =
            zonesSource[`slot_${i}`] ??
            zonesSource[`zone_${i}`] ??
            zonesSource[`zone${i}`] ??
            zonesSource[`grid${i}`] ??
            zonesSource[String(i)];
          if (node === undefined || node === null) continue;
          const zoneKey = `${i}區`;

          if (typeof node === 'object' && typeof node.present === 'boolean') {
            const currentPresent = node.present;
            const prevPresent = syncedMap[zoneKey];
            if (typeof prevPresent !== 'boolean') {
              syncedMap[zoneKey] = currentPresent;
              syncedMapChanged = true;
              continue;
            }
            if (currentPresent !== prevPresent) {
              syncedMap[zoneKey] = currentPresent;
              syncedMapChanged = true;
              if (prevPresent === true && currentPresent === false) {
                const targetProduct = productsRef.current.find(
                  (p) => normalizeZone(p.zone) === zoneKey && p.status === 'using' && !isProductExpired(p)
                );
                if (targetProduct) pendingUpdates.push({ productId: targetProduct.id, diff: 1, zoneKey });
              }
            }
            continue;
          }

          const currentCycle =
            typeof node === 'number'
              ? node
              : Number(node.cycleCount ?? node.count ?? node.takeCount ?? node.uses ?? 0);
          if (Number.isNaN(currentCycle)) continue;
          if (typeof syncedMap[zoneKey] !== 'number') {
            syncedMap[zoneKey] = currentCycle;
            syncedMapChanged = true;
            continue;
          }
          const diff = currentCycle - (syncedMap[zoneKey] as number);
          if (diff > 0) {
            syncedMap[zoneKey] = currentCycle;
            syncedMapChanged = true;
            const targetProduct = productsRef.current.find(
              (p) => normalizeZone(p.zone) === zoneKey && p.status === 'using' && !isProductExpired(p)
            );
            if (targetProduct) pendingUpdates.push({ productId: targetProduct.id, diff, zoneKey });
          }
        }

        if (syncedMapChanged) {
          await AsyncStorage.setItem(LAST_SYNCED_CYCLES_KEY, JSON.stringify(syncedMap));
        }

        if (pendingUpdates.length > 0) {
          const today = getTodayStr();
          setUsageLogs((prev) => {
            const list = [...(prev[today] || [])];
            pendingUpdates.forEach((u) => {
              for (let k = 0; k < u.diff; k++) list.push(u.productId);
            });
            return pruneUsageLogs({ ...prev, [today]: list });
          });

          setProducts((prev) => {
            const next = prev.map((p) => {
              const hit = pendingUpdates.find((u) => u.productId === p.id);
              if (!hit) return p;
              const nextCount = (p.useCount || 0) + hit.diff;
              const expKey = `use_${p.id}_${today}`;
              if (!usedExpKeysRef.current.includes(expKey)) {
                setUsedExpKeys((keys) => (keys.includes(expKey) ? keys : [...keys, expKey]));
                setBonus((b) => b + 5);
              }
              showToast(`📦 ${hit.zoneKey}「${p.name}」自動計次（累計 ${nextCount} 次）`);
              return { ...p, useCount: nextCount };
            });

            if (authRef.current.logged) {
              fetch(`${authRef.current.api.replace(/\/$/, '')}/api/sync`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: authRef.current.email.trim(), products: next }),
              }).catch(() => {});
            }
            return next;
          });
        }
      },
      (error) => console.error('[Firebase RTDB 監聽錯誤]:', error)
    );
    return () => unsubscribe();
  }, [isLoaded]);

  // 監聽 ESP32 遠端換網觸發狀態
  useEffect(() => {
    if (!isLoaded) return;
    const triggerRef = ref(rtdb, '/config/wifi/update_trigger');
    const unsubscribe = onValue(triggerRef, (snapshot) => {
      const triggered = snapshot.val();
      if (triggered === true) {
        setWifiStatusText('指令已送出，等待收納盒接收並重啟...');
      } else if (triggered === false && wifiUpdating) {
        setWifiUpdating(false);
        setWifiStatusText('收納盒已收到新 Wi-Fi 並開始重新連線！');
        showToast('已成功傳送 Wi-Fi 設定給收納盒');
      }
    });
    return () => unsubscribe();
  }, [isLoaded, wifiUpdating]);

  const handleUpdateBoxWifi = async () => {
    const ssid = wifiForm.ssid.trim();
    if (!ssid) return Alert.alert('請輸入 Wi-Fi 名稱', 'SSID 不能為空喔！');
    try {
      setWifiUpdating(true);
      setWifiStatusText('正在傳送指令至雲端...');
      await set(ref(rtdb, '/config/wifi'), {
        ssid,
        password: wifiForm.password,
        update_trigger: true,
      });
      showToast('已送出換網指令');
    } catch {
      setWifiUpdating(false);
      setWifiStatusText('傳送失敗，請確認網路連線或 Firebase 規則');
      Alert.alert('設定失敗', '無法寫入 Firebase，請檢查網路狀態。');
    }
  };

  const fetchCommunityPosts = async () => {
    setCommLoading(true);
    try {
      const json = await (await fetch(COMMUNITY_API_URL)).json();
      if (json.success && Array.isArray(json.data)) setPosts(json.data);
      else Alert.alert('讀取社群貼文失敗', json.message || 'Google 試算表回傳格式不正確。');
    } catch {
      Alert.alert('連線提示', '暫時無法讀取雲端評論，請確認網路連線後再試');
    } finally {
      setCommLoading(false);
    }
  };

  useEffect(() => {
    if (tab === 'dashboard' && sub.home === 'community') {
      fetchCommunityPosts();
    }
  }, [tab, sub.home, sub.rec]);
  const syncBackend = async (
    path: '/api/sync' | '/api/test-notify',
    targetEmail = auth.email,
    list = products,
    silent = false
  ) => {
    try {
      const r = await fetch(`${auth.api.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail.trim(), products: list }),
      });
      const d = await r.json();
      if (!silent) Alert.alert(d.success ? '完成' : '提示', d.message || '雲端同步完成');
    } catch {
      if (!silent) Alert.alert('已登入本機模式', '若需自動寄信提醒，請確認電腦後端已啟動並設定正確 IP。');
    }
  };

  const handleLogin = (provider?: string) => {
    if (provider) return Alert.alert('請使用 Google 登入', '其他第三方登入尚未串接正式驗證。');
    const mail = auth.email.trim();
    if (!provider && (!mail.includes('@') || auth.pass.length < 4)) {
      return Alert.alert('帳號或密碼格式錯誤', '請輸入有效 Email 與至少 4 碼密碼');
    }
    setProducts([]);
    setAuth((a) => ({ ...a, logged: true, email: mail, name: a.name.trim() || mail.split('@')[0] }));
    loadFromBackend(mail);
  };

  const updateProductsWithSync = (updater: (prev: AppProduct[]) => AppProduct[]) => {
    setProducts((prev) => {
      const next = updater(prev);
      if (auth.logged) syncBackend('/api/sync', auth.email, next, true);
      return next;
    });
  };

  const openProductForm = (target?: AppProduct) => {
    setEditingId(target ? target.id : null);
    const price = normalizePrice(target?.price);
    setPriceInput(price === null ? '' : String(price));
    setForm(
      target ? { ...target } : blankProduct(activeCat !== '全部' ? activeCat : categories[0] || '口紅')
    );
    setModal('productForm');
  };
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const uploadProductPhoto = async (uri: string): Promise<string> => {
    if (!uri || /^https:\/\//i.test(uri)) return uri;

    const FileSystem = require('expo-file-system/legacy');

    const response = await FileSystem.uploadAsync(
      `${auth.api.replace(/\/$/, '')}/api/images/upload`,
      uri,
      {
        fieldName: 'image',
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        mimeType: 'image/jpeg',
        parameters: {},
      }
    );

    let result: any;

    try {
      result = JSON.parse(response.body);
    } catch {
      throw new Error(`伺服器回傳格式錯誤（HTTP ${response.status}）`);
    }

    if (
      response.status < 200 ||
      response.status >= 300 ||
      !result.success ||
      !result.url
    ) {
      throw new Error(result.message || '圖片上傳失敗');
    }

    return result.url;
  };

  const saveProduct = async () => {
    if (!form.brand.trim() || !form.name.trim()) return Alert.alert('請填寫品牌與品名');
    if (uploadingPhoto) return;
    const price = parsePriceInput(priceInput);
    if (price === undefined) return Alert.alert('價格格式不正確', '請輸入非負的有效價格（最多兩位小數），或留空。');
    let nextForm = { ...form, price };
    if (nextForm.photo && !/^https:\/\//i.test(nextForm.photo)) {
      if (!auth.logged) return Alert.alert('請先登入', '雲端圖片上傳需要先登入 Google 帳號。');
      setUploadingPhoto(true);
      try { nextForm.photo = await uploadProductPhoto(nextForm.photo); }
      catch (error: any) { setUploadingPhoto(false); return Alert.alert('圖片未上傳', error.message || '請檢查網路及後端設定後重試，商品尚未儲存。'); }
      setUploadingPhoto(false);
    }
    updateProductsWithSync((prev) =>
      editingId
        ? prev.map((p) => (p.id === editingId ? { ...p, ...nextForm } : p))
        : [{ ...nextForm, id: Date.now().toString(), createdAt: new Date().toISOString() }, ...prev]
    );
    setModal('none');
    setEditingId(null);
    showToast(editingId ? '已更新商品資訊' : '已新增至化妝櫃');
    if (returnToManage) {
      setReturnToManage(false);
      setShowManagePage(true);
    } else if (returnToCatEdit) {
      setReturnToCatEdit(false);
      setShowCatEditPage(true);
    }
  };

  const capturePhoto = async (mode: 'camera' | 'library') => {
    try {
      const perm =
        mode === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (perm.status !== 'granted') return Alert.alert('需要權限', '請至手機設定允許存取相機或相簿');
      const res =
        mode === 'camera'
          ? await ImagePicker.launchCameraAsync({ quality: 0.7 })
          : await ImagePicker.launchImageLibraryAsync({ quality: 0.7 });
      if (!res.canceled && res.assets?.[0]) setForm((prev) => ({ ...prev, photo: res.assets[0].uri }));
    } catch {
      Alert.alert('無法開啟相機或相簿');
    }
  };

  const handleCloseDetail = () => {
    setDetailId(null);
    if (returnToManage) {
      setReturnToManage(false);
      setShowManagePage(true);
    } else if (returnToCatEdit) {
      setReturnToCatEdit(false);
      setShowCatEditPage(true);
    }
  };

  const using = products.filter((p) => p.status === 'using');
  const finished = products.filter((p) => p.status === 'finished');
  const pending = using.filter((p) => getDaysLeft(p.expiry) <= 30);
  const rated = products.filter((p) => typeof p.rating === 'number');
  const avg = rated.length
    ? (rated.reduce((sum, p) => sum + (p.rating || 0), 0) / rated.length).toFixed(1)
    : '0.0';

  const badges: BadgeItem[] = useMemo(() => {
    const countCat = (c: string) => products.filter((p) => p.category === c).length;
    return [
      { animal: 'cat' as const, name: '初入美妝', desc: '收藏第 1 件商品', value: products.length, target: 1, tone: 'pink' as const },
      { animal: 'dog' as const, name: '底妝研究員', desc: '收藏 5 件底妝', value: countCat('粉底液'), target: 5, tone: 'melon' as const },
      { animal: 'fox' as const, name: '唇彩控', desc: '收藏 5 件口紅', value: countCat('口紅'), target: 5, tone: 'pink' as const },
      { animal: 'hamster' as const, name: '腮紅收藏家', desc: '收藏 5 件腮紅', value: countCat('腮紅'), target: 5, tone: 'yellow' as const },
      { animal: 'owl' as const, name: '眼妝玩家', desc: '收藏 5 盤眼影', value: countCat('眼影盤'), target: 5, tone: 'lilac' as const },
      { animal: 'bird' as const, name: '心得編輯', desc: '完成 5 筆評分心得', value: products.filter((p) => Number(p.rating) > 0 && String(p.review || '').trim()).length, target: 5, tone: 'sky' as const },
      { animal: 'pig' as const, name: '整理達人', desc: '建立 3 個自訂分類', value: collections.filter((c) => c !== '全部').length, target: 3, tone: 'melon' as const },
      { animal: 'crab' as const, name: '美妝典藏家', desc: '收藏總數達 30 件', value: products.length, target: 30, tone: 'yellow' as const },
    ].map((b) => ({
      ...b,
      isUnlocked: b.value >= b.target,
      progress: Math.min(100, Math.round((b.value / b.target) * 100)),
    }));
  }, [products, collections]);

  const unlocked = badges.filter((b) => b.isUnlocked).length;
  const exp = products.length * 15 + finished.length * 30 + unlocked * 25 + bonus;
  const lv = Math.floor(exp / 100) + 1;
  const lvTitle = ['哈密瓜汽水兔', '四葉草幸運兔', '粉彩星星兔', '平成美妝女王'][Math.min(lv - 1, 3)];

  if (showSplash) {
    return (
      <LoadingScreen
        progress={splashProgress}
        isFinished={splashFinished}
        onFinish={() => setShowSplash(false)}
      />
    );
  }

  return (
    <SafeAreaProvider>
      <View style={[s.safe, { backgroundColor: T.bg }]}>
        {themeMode === 'warm' && <HeiseiBackdrop />}
        <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
          <View style={{ flex: 1 }}>
            <StatusBar barStyle={themeMode === 'dark' ? 'light-content' : 'dark-content'} />

            <View style={s.topBar}>
              {tab === 'dashboard' && (
                <View style={s.homeTabsScreenCentered} pointerEvents="box-none">
                  <FlatTabs
                    T={T}
                    items={[['community', '社群'], ['recommend', '推薦']]}
                    centered
                    current={sub.home}
                    onChange={(home) => setSub((v) => ({ ...v, home }))}
                  />
                </View>
              )}
              {tab === 'products' && (
                <FlatTabs
                  T={T}
                  items={[['all', '全部'], ['finished', '已空瓶'], ['expiring', '快到期'], ['collections', '收藏集']]}
                  current={sub.prod}
                  onChange={(prod) => { setActiveCat('全部'); setSub((v) => ({ ...v, prod })); }}
                />
              )}
              {tab === 'records' && (
                <FlatTabs
                  T={T}
                  items={[['mine', '我的心得'], ['badges', '徽章'], ['charts', '統計']]}
                  current={sub.rec}
                  onChange={(rec) => setSub((v) => ({ ...v, rec }))}
                />
              )}
              {tab === 'profile' && <Text style={[s.homeTitle, { color: T.text }]}>我的</Text>}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginLeft: 'auto', zIndex: 2 }}>
                {tab === 'profile' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={showProfileWifi ? '收合智慧收納盒 Wi-Fi 設定' : '展開智慧收納盒 Wi-Fi 設定'}
                    accessibilityState={{ expanded: showProfileWifi }}
                    onPress={() => setShowProfileWifi((visible) => !visible)}
                    hitSlop={8}
                    style={{ minWidth: 52, height: 38, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Ionicons name="wifi-outline" size={23} color={T.text} />
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="開啟收藏愛用"
                    onPress={() => setShowFavorites(true)}
                    hitSlop={8}
                    style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Ionicons name="heart-outline" size={25} color={T.text} />
                  </Pressable>
                )}
                <PlusButton color={T.text} onPress={() => openProductForm()} />
              </View>
            </View>

            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              {...swipeResponder.panHandlers}
            >
              <ScrollView
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: 28 }}
              >
                
                  {tab === 'dashboard' && (
                  <DashboardScreen
                    subHome={sub.home}
                    using={using}
                    products={products}
                    categories={categories}
                    posts={posts}
                    setPosts={setPosts}
                    likedPostIds={likedPostIds}
                    setLikedPostIds={setLikedPostIds}
                    myPostIds={myPostIds}
                    setMyPostIds={setMyPostIds}
                    commLoading={commLoading}
                    onFetchPosts={fetchCommunityPosts}
                    onNavigateTab={(nextTab, subProd) => {
                      if (subProd) setSub((v) => ({ ...v, prod: subProd === 'using' ? 'all' : subProd }));
                      setTab(nextTab);
                    }}
                    onOpenProductDetail={(id) => setDetailId(id)}
                    onGoAdd={() => openProductForm()}
                    onPet={() => {
                      const lines = [
                        '今天適合擦溫柔奶茶色',
                        '記得先用快到期的保養品喔',
                        '小兔正在陪你整理化妝櫃',
                        '今天也辛苦了，好好保養一下',
                      ];
                      showToast(lines[Math.floor(Math.random() * lines.length)]);
                    }}
                    showToast={showToast}
                    {...({ themeMode, T } as any)}
                  />
                )}

                {tab === 'products' && (
                  <ProductsScreen
                    subProd={sub.prod}
                    products={products}
                    categories={categories}
                    activeCat={activeCat}
                    setActiveCat={setActiveCat}
                    onToggleLike={(id, currentlyLiked) => {
                      updateProductsWithSync((prev) => prev.map((x) => (x.id === id ? { ...x, liked: !x.liked } : x)));
                      showToast(currentlyLiked ? '已取消收藏' : '已加入最愛');
                    }}
                    onOpenProductDetail={(id, returnTo) => {
                      if (returnTo === 'manage') setReturnToManage(true);
                      if (returnTo === 'catEdit') setReturnToCatEdit(true);
                      setDetailId(id);
                    }}
                    onUpdateProducts={updateProductsWithSync}
                    onAddCategory={(name) => {
                      setCategories((prev) => [...prev, name]);
                      if (!collections.includes(name)) setCollections((prev) => [...prev, name]);
                    }}
                    onRenameCategory={(oldName, newName) => {
                      setCategories((prev) => prev.map((c) => (c === oldName ? newName : c)));
                      setCollections((prev) => prev.map((c) => (c === oldName ? newName : c)));
                      updateProductsWithSync((prev) =>
                        prev.map((p) => ({
                          ...p,
                          category: p.category === oldName ? newName : p.category,
                          collections: Array.isArray(p.collections)
                            ? p.collections.map((c) => (c === oldName ? newName : c))
                            : p.collections,
                        }))
                      );
                      if (activeCat === oldName) setActiveCat(newName);
                    }}
                    onDeleteCategory={(catName) => {
                      setCategories((prev) => prev.filter((c) => c !== catName));
                      setCollections((prev) => prev.filter((c) => c !== catName));
                      updateProductsWithSync((prev) =>
                        prev.map((p) => ({
                          ...p,
                          collections: Array.isArray(p.collections)
                            ? p.collections.filter((c) => c !== catName)
                            : p.collections,
                        }))
                      );
                      if (activeCat === catName) setActiveCat('全部');
                    }}
                    showManagePage={showManagePage}
                    setShowManagePage={setShowManagePage}
                    showCatEditPage={showCatEditPage}
                    setShowCatEditPage={setShowCatEditPage}
                    showToast={showToast}
                    {...({ themeMode, T } as any)}
                  />
                )}

                {tab === 'records' && sub.rec !== 'mine' && (
                  <StatsScreen
                    subStat={sub.rec}
                    badges={badges}
                    products={products}
                    using={using}
                    finished={finished}
                    usageLogs={usageLogs}
                    onOpenProductDetail={(id) => setDetailId(id)}
                    {...({ themeMode, T } as any)}
                  />
                )}

                {tab === 'records' && sub.rec === 'mine' && (
                  <RecordsScreen
                    subRec={sub.rec}
                    products={products}
                    categories={categories}
                    avg={avg}
                    posts={posts}
                    setPosts={setPosts}
                    likedPostIds={likedPostIds}
                    setLikedPostIds={setLikedPostIds}
                    myPostIds={myPostIds}
                    setMyPostIds={setMyPostIds}
                    commLoading={commLoading}
                    onFetchPosts={fetchCommunityPosts}
                    onOpenProductDetail={(id) => setDetailId(id)}
                    onOpenReviewModal={(p) => {
                      setReviewTarget(p);
                      setLocalReview({ rating: p.rating || 5, text: p.review || '' });
                    }}
                    onGoAddProduct={() => openProductForm()}
                    showToast={showToast}
                    {...({ themeMode, T } as any)}
                  />
                )}

                {tab === 'profile' && (
                  <ProfileScreen
                    showWifiSettings={showProfileWifi}
                    wifiForm={wifiForm}
                    setWifiForm={setWifiForm}
                    wifiUpdating={wifiUpdating}
                    wifiStatusText={wifiStatusText}
                    onUpdateBoxWifi={handleUpdateBoxWifi}
                    auth={auth}
                    setAuth={setAuth}
                    onLogin={handleLogin}
                    {...({ googleDisabled: !googleReq, onGoogleLogin: () => promptGoogleAsync() } as any)}
                    onSyncBackend={(path) => syncBackend(path)}
                    onShowOnboarding={() => setShowOnboarding(true)}
                    products={products}
                    usageLogs={usageLogs}
                    collections={collections}
                    categories={categories}
                    finishedCount={finished.length}
                    unlockedCount={unlocked}
                    lv={lv}
                    lvTitle={lvTitle}
                    {...({ themeMode, T, onChangeTheme: toggleThemeMode } as any)}
                  />
                )}
              </ScrollView>
            </KeyboardAvoidingView>

            {/* 底部導覽列 */}
            <PixelBox
              style={[s.navDockOuter, themeMode === 'dark' && { backgroundColor: T.navBg, borderColor: T.border }]}
              innerStyle={[s.navDockInner, { backgroundColor: T.navBg }]}
            >
              {(['dashboard', 'products', 'records', 'profile'] as Tab[]).map((id) => (
                <Pressable
                  key={id}
                  onPress={() => { if (id === 'products') { setActiveCat('全部'); setSub((v) => ({ ...v, prod: 'all' })); } setTab(id); }}
                  style={[
                    s.navItem,
                    tab === id && { backgroundColor: themeMode === 'dark' ? '#262626' : '#F3ECE0' },
                  ]}
                >
                  <NavGlyph id={id} active={tab === id} />
                </Pressable>
              ))}
            </PixelBox>
          </View>

          {!!toastMsg && (
            <View pointerEvents="none" style={[s.toastWrap, { backgroundColor: T.btnBg }]}>
              <Text style={[s.toastTxt, { color: T.btnText }]}>{toastMsg}</Text>
            </View>
          )}

          {/* 彈窗 A：新增 / 編輯商品 */}
          <SheetModal
            visible={modal === 'productForm'}
            onClose={() => {
              setModal('none');
              if (returnToManage) {
                setReturnToManage(false);
                setShowManagePage(true);
              } else if (returnToCatEdit) {
                setReturnToCatEdit(false);
                setShowCatEditPage(true);
              }
            }}
            title={`✦ ${editingId ? '編輯商品' : '新增商品'}`}
          >
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
                <Pressable
                  onPress={() =>
                    Alert.alert('加入商品照片', '請選擇照片來源', [
                      { text: '相機拍照', onPress: () => capturePhoto('camera') },
                      { text: '從相簿選擇', onPress: () => capturePhoto('library') },
                      { text: '取消', style: 'cancel' },
                    ])
                  }
                  style={s.photoDrop}
                >
                  {form.photo ? (
                    <Image source={{ uri: form.photo }} style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <View style={{ alignItems: 'center' }}>
                      <Ionicons name="camera-outline" size={24} color={HEISEI.colors.text} />
                      <Text style={[s.sub, { marginTop: 4 }]}>上傳照片</Text>
                    </View>
                  )}
                </Pressable>
                <View style={{ flex: 1, gap: 8 }}>
                  <TextInput
                    value={form.brand}
                    onChangeText={(v) => setForm({ ...form, brand: v })}
                    placeholder="品牌（如 CHANEL）"
                    placeholderTextColor={HEISEI.colors.textMuted}
                    style={[s.input, { paddingVertical: 9 }]}
                  />
                  <TextInput
                    value={form.name}
                    onChangeText={(v) => setForm({ ...form, name: v })}
                    placeholder="商品名稱..."
                    placeholderTextColor={HEISEI.colors.textMuted}
                    style={[s.input, { paddingVertical: 9 }]}
                  />
                  <Pressable onPress={openDatePicker} style={[s.dateField, { paddingVertical: 9 }]}>
                    <Ionicons
                      name="calendar-outline"
                      size={16}
                      color={form.expiry ? HEISEI.colors.ink : HEISEI.colors.textMuted}
                    />
                    <Text
                      style={[s.dateFieldTxt, !form.expiry && { color: HEISEI.colors.textMuted }]}
                      numberOfLines={1}
                    >
                      {form.expiry || '有效期限（選填）'}
                    </Text>
                    {!!form.expiry && (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          setForm((prev) => ({ ...prev, expiry: '' }));
                        }}
                        hitSlop={8}
                      >
                        <Ionicons name="close-circle" size={16} color={HEISEI.colors.textMuted} />
                      </Pressable>
                    )}
                  </Pressable>
                </View>
              </View>
              <Text style={s.secLabel}>購入價格（NT$，選填）</Text>
              <TextInput
                accessibilityLabel="購入價格"
                value={priceInput}
                onChangeText={setPriceInput}
                keyboardType="decimal-pad"
                placeholder="例如 350（贈品可輸入 0）"
                placeholderTextColor={HEISEI.colors.textMuted}
                style={[s.input, { paddingVertical: 10 }]}
              />
              <Text style={[s.sub, { marginTop: 4 }]}>發表社群評論時會自動帶入此價格。</Text>
              <TextInput
                value={form.notes}
                onChangeText={(v) => setForm({ ...form, notes: v })}
                placeholder="備註（選填）"
                placeholderTextColor={HEISEI.colors.textMuted}
                style={[s.input, { marginTop: 8, paddingVertical: 9 }]}
              />
              <Text style={s.secLabel}>選擇分類</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {categories.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => setForm({ ...form, category: c })}
                    style={[s.chip, form.category === c && s.chipOn]}
                  >
                    <Text style={[s.pillTxt, form.category === c && { color: '#FFFFFF' }]}>{c}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <Text style={s.secLabel}>放入位置（無／1~20區）</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {['無', ...Array.from({ length: 20 }, (_, i) => `${i + 1}區`)].map((z) => (
                  <Pressable
                    key={z}
                    onPress={() => setForm({ ...form, zone: z })}
                    style={[s.chip, form.zone === z && s.chipOn]}
                  >
                    <Text style={[s.pillTxt, form.zone === z && { color: '#FFFFFF' }]}>{z}</Text>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, marginBottom: 8 }}>
                <Pressable
                  onPress={() => {
                    setModal('none');
                    if (returnToManage) {
                      setReturnToManage(false);
                      setShowManagePage(true);
                    } else if (returnToCatEdit) {
                      setReturnToCatEdit(false);
                      setShowCatEditPage(true);
                    }
                  }}
                  style={s.btnCancel}
                >
                  <Text style={s.title}>取消</Text>
                </Pressable>
                <Pressable onPress={saveProduct} style={s.btnConfirm}>
                  <Text style={[s.title, { color: HEISEI.colors.cream }]}>儲存</Text>
                </Pressable>
              </View>
            </ScrollView>
          </SheetModal>

          {/* 彈窗 A-2：內建日曆選擇有效期限 */}
          <CenterModal visible={showDatePicker} onClose={() => setShowDatePicker(false)} title="選擇有效期限" rightLabel="取消">
            <View style={s.calSelectorRow}>
              <Pressable
                onPress={() => setCalMode((prev) => (prev === 'year' ? 'day' : 'year'))}
                style={[s.calSelectorBtn, calMode === 'year' && s.calSelectorBtnActive]}
              >
                <Text style={[s.calSelectorTxt, calMode === 'year' && { color: '#FFFFFF' }]}>
                  {calCursor.year} 年
                </Text>
                <Ionicons
                  name={calMode === 'year' ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={calMode === 'year' ? '#FFFFFF' : HEISEI.colors.ink}
                />
              </Pressable>
              <Pressable
                onPress={() => setCalMode((prev) => (prev === 'month' ? 'day' : 'month'))}
                style={[s.calSelectorBtn, calMode === 'month' && s.calSelectorBtnActive]}
              >
                <Text style={[s.calSelectorTxt, calMode === 'month' && { color: '#FFFFFF' }]}>
                  {calCursor.month + 1} 月
                </Text>
                <Ionicons
                  name={calMode === 'month' ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color={calMode === 'month' ? '#FFFFFF' : HEISEI.colors.ink}
                />
              </Pressable>
            </View>

            {calMode === 'year' && (
              <ScrollView style={{ maxHeight: 240 }} showsVerticalScrollIndicator={false}>
                <View style={s.calPickGrid}>
                  {yearOptions.map((y) => {
                    const active = calCursor.year === y;
                    return (
                      <Pressable
                        key={y}
                        onPress={() => {
                          setCalCursor((prev) => ({ ...prev, year: y }));
                          setCalMode('month');
                        }}
                        style={[s.calPickItem, active && s.calPickItemActive]}
                      >
                        <Text style={[s.calPickTxt, active && { color: '#FFFFFF', fontWeight: '700' }]}>{y}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            {calMode === 'month' && (
              <View style={[s.calPickGrid, { paddingVertical: 8 }]}>
                {Array.from({ length: 12 }, (_, m) => {
                  const active = calCursor.month === m;
                  return (
                    <Pressable
                      key={m}
                      onPress={() => {
                        setCalCursor((prev) => ({ ...prev, month: m }));
                        setCalMode('day');
                      }}
                      style={[s.calPickItem, active && s.calPickItemActive]}
                    >
                      <Text style={[s.calPickTxt, active && { color: '#FFFFFF', fontWeight: '700' }]}>
                        {m + 1} 月
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {calMode === 'day' && (
              <>
                <View style={s.calWeekRow}>
                  {['日', '一', '二', '三', '四', '五', '六'].map((w) => (
                    <Text key={w} style={s.calWeekTxt}>{w}</Text>
                  ))}
                </View>
                <View style={s.calGrid}>
                  {calendarCells.map((day, idx) => {
                    if (day === null) return <View key={`empty_${idx}`} style={s.calCell} />;
                    const dateStr = formatDateStr(calCursor.year, calCursor.month, day);
                    const isSelected = form.expiry === dateStr;
                    const isToday = todayStr === dateStr;
                    return (
                      <Pressable
                        key={dateStr}
                        onPress={() => {
                          setForm((prev) => ({ ...prev, expiry: dateStr }));
                          setShowDatePicker(false);
                        }}
                        style={s.calCell}
                      >
                        <View
                          style={[
                            s.calDayCircle,
                            isToday && !isSelected && s.calDayToday,
                            isSelected && s.calDaySelected,
                          ]}
                        >
                          <Text style={[s.calDayTxt, isSelected && { color: '#FFFFFF', fontWeight: '700' }]}>
                            {day}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <Pressable
                onPress={() => {
                  setForm((prev) => ({ ...prev, expiry: '' }));
                  setShowDatePicker(false);
                }}
                style={[s.btnCancel, { paddingVertical: 11 }]}
              >
                <Text style={s.sub}>清除日期</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setForm((prev) => ({ ...prev, expiry: todayStr }));
                  setShowDatePicker(false);
                }}
                style={[s.btnConfirm, { paddingVertical: 11 }]}
              >
                <Text style={[s.sub, { color: '#FFFFFF', fontWeight: '600' }]}>設為今天</Text>
              </Pressable>
            </View>
          </CenterModal>

          {/* 彈窗 C：新增分類 */}
          <CenterModal visible={modal === 'addCat'} onClose={() => setModal('none')} title="新增商品分類" rightLabel="取消">
            <TextInput
              value={newCol}
              onChangeText={setNewCol}
              placeholder="輸入分類名稱（例如：香氛、防曬）"
              placeholderTextColor={HEISEI.colors.textMuted}
              style={[s.input, { marginVertical: 14 }]}
            />
            <CandyButton
              tone="melon"
              label="確認新增"
              onPress={() => {
                const t = newCol.trim();
                if (!t) return;
                if (!categories.includes(t)) setCategories([...categories, t]);
                if (!collections.includes(t)) setCollections([...collections, t]);
                setActiveCat(t);
                setModal('none');
                showToast(`已新增分類「${t}」`);
              }}
            />
          </CenterModal>

          {/* 彈窗 D：30天內到期提醒 */}
          <CenterModal
            visible={modal === 'expiry'}
            onClose={() => {
              setSelectedExpiryIds([]);
              setModal('none');
            }}
            title={`30天內到期 (${pending.length})`}
          >
            {pending.length > 0 && (
              <View style={[s.row, { marginTop: 8, marginBottom: 4 }]}>
                <Text style={s.sub}>已選 {selectedExpiryIds.length} 件</Text>
                <Pressable
                  onPress={() => {
                    if (selectedExpiryIds.length === pending.length) {
                      setSelectedExpiryIds([]);
                    } else {
                      setSelectedExpiryIds(pending.map((p) => p.id));
                    }
                  }}
                  hitSlop={8}
                >
                  <Text style={{ fontSize: 13, fontWeight: '600', color: HEISEI.colors.ink }}>
                    {selectedExpiryIds.length === pending.length ? '取消全選' : '全選'}
                  </Text>
                </Pressable>
              </View>
            )}

            <ScrollView style={{ maxHeight: 300, marginVertical: 10 }}>
              {pending.length ? (
                pending.map((p) => {
                  const isSelected = selectedExpiryIds.includes(p.id);
                  const daysLeft = getDaysLeft(p.expiry);
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() =>
                        setSelectedExpiryIds((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                        )
                      }
                      style={[
                        s.prodTagBox,
                        { marginTop: 0, marginBottom: 8 },
                        isSelected && { backgroundColor: '#EFE6D8', borderWidth: 1, borderColor: HEISEI.colors.ink },
                      ]}
                    >
                      <Ionicons
                        name={isSelected ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={isSelected ? HEISEI.colors.ink : HEISEI.colors.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={s.sub}>
                          {daysLeft < 0 ? `已過期 ${Math.abs(daysLeft)} 天` : `剩餘 ${daysLeft} 天`} · {p.zone}
                        </Text>
                        <Text style={s.title} numberOfLines={1}>
                          {p.brand} {p.name}
                        </Text>
                        <Text style={{ color: HEISEI.colors.danger, fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                          效期 {p.expiry}
                        </Text>
                      </View>
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation?.();
                          setSelectedExpiryIds([]);
                          setModal('none');
                          setDetailId(p.id);
                        }}
                        hitSlop={8}
                        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingLeft: 6 }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '600', color: HEISEI.colors.textMuted }}>詳情</Text>
                        <Ionicons name="chevron-forward" size={14} color={HEISEI.colors.textMuted} />
                      </Pressable>
                    </Pressable>
                  );
                })
              ) : (
                <Text style={[s.muted, { textAlign: 'center', paddingVertical: 20 }]}>
                  目前無 30 天內即將過期的商品
                </Text>
              )}
            </ScrollView>

            {pending.length > 0 && (
              <Pressable
                disabled={!selectedExpiryIds.length}
                onPress={() => {
                  const count = selectedExpiryIds.length;
                  updateProductsWithSync((prev) =>
                    prev.map((p) =>
                      selectedExpiryIds.includes(p.id) ? { ...p, status: 'finished' as const } : p
                    )
                  );
                  setSelectedExpiryIds([]);
                  setModal('none');
                  showToast(`已將 ${count} 件商品標記為已空瓶`);
                }}
                style={[
                  s.btnConfirm,
                  { flex: 0, width: '100%', paddingVertical: 13, marginTop: 4 },
                  !selectedExpiryIds.length && { opacity: 0.4 },
                ]}
              >
                <Text style={[s.title, { color: '#FFFFFF' }]}>
                  標為已丟棄{selectedExpiryIds.length ? ` (${selectedExpiryIds.length})` : ''}
                </Text>
              </Pressable>
            )}
          </CenterModal>

          {/* 彈窗 E：商品詳情 */}
          <SheetModal visible={!!detail} onClose={handleCloseDetail} bg={HEISEI.colors.bgSoft}>
            {detail && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.brand}>{detail.brand} / {detail.zone}</Text>
                    <Text style={s.h1}>{detail.name}</Text>
                  </View>
                  <CandyButton small tone="pink" label="關閉" onPress={handleCloseDetail} />
                </View>
                {!!detail.photo && (
                  <View style={[s.photoFrame, { width: '100%', height: 150, marginVertical: 10 }]}>
                    <Image source={{ uri: detail.photo }} style={{ width: '100%', height: '100%' }} />
                  </View>
                )}
                <View style={[s.grid, { marginTop: 10 }]}>
                  {(
                    [
                      ['分類', detail.category],
                      ['購入價格', formatPrice(detail.price)],
                      ['效期', detail.expiry || '無期限'],
                      ['狀態', detail.status === 'finished' ? '已空瓶' : '使用中'],
                      ['累計使用', `${detail.useCount || 0} 次`],
                    ] as [string, string][]
                  ).map(([k, v]) => (
                    <View key={k} style={s.specItem}>
                      <Text style={s.sub}>{k}</Text>
                      <Text style={s.txt}>{v}</Text>
                    </View>
                  ))}
                </View>
                {!!detail.notes && <Text style={[s.sub, { marginBottom: 8 }]}>備註：{detail.notes}</Text>}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
                  <CandyButton
                    small
                    tone="sky"
                    label="編輯"
                    onPress={() => {
                      const t = detail;
                      setDetailId(null);
                      openProductForm(t);
                    }}
                  />
                  <CandyButton
                    small
                    tone="yellow"
                    label="心得"
                    onPress={() => {
                      setReviewTarget(detail);
                      setLocalReview({ rating: detail.rating || 5, text: detail.review || '' });
                    }}
                  />
                  <CandyButton
                    small
                    tone="melon"
                    label="空瓶 +30EXP"
                    onPress={() => {
                      updateProductsWithSync((v) =>
                        v.map((x) => (x.id === detail.id ? { ...x, status: 'finished' } : x))
                      );
                      handleCloseDetail();
                      showToast('已標記空瓶！+30 EXP');
                    }}
                  />
                  <CandyButton
                    small
                    tone="pink"
                    label="刪除"
                    onPress={() => {
                      updateProductsWithSync((v) => v.filter((x) => x.id !== detail.id));
                      handleCloseDetail();
                      showToast('已刪除商品');
                    }}
                  />
                </View>
              </ScrollView>
            )}
          </SheetModal>

          {/* 彈窗 F：個人商品評分心得 */}
          <CenterModal visible={!!reviewTarget} onClose={() => setReviewTarget(null)} title="商品評分與心得">
            <View style={{ flexDirection: 'row', gap: 10, marginVertical: 14, justifyContent: 'center' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  onPress={() => setLocalReview((r) => ({ ...r, rating: n }))}
                  style={s.starBtn}
                >
                  <Ionicons
                    name={n <= localReview.rating ? 'star' : 'star-outline'}
                    size={28}
                    color={n <= localReview.rating ? '#F4C64E' : '#D6C9B8'}
                  />
                </Pressable>
              ))}
            </View>
            <TextInput
              value={localReview.text}
              onChangeText={(t) => setLocalReview((r) => ({ ...r, text: t }))}
              placeholder="寫下使用心得..."
              placeholderTextColor={HEISEI.colors.textMuted}
              style={s.input}
            />
            <CandyButton
              tone="melon"
              label="儲存心得"
              style={{ marginTop: 14 }}
              onPress={() => {
                if (reviewTarget) {
                  updateProductsWithSync((v) =>
                    v.map((p) =>
                      p.id === reviewTarget.id
                        ? { ...p, rating: localReview.rating, review: localReview.text }
                        : p
                    )
                  );
                  setReviewTarget(null);
                  showToast('已儲存心得評價');
                }
              }}
            />
          </CenterModal>

          {/* 收藏愛用：沿用主版本商品、貼文收藏狀態，避免產生第二份資料 */}
          <FavoritesScreen
            visible={showFavorites}
            onClose={() => setShowFavorites(false)}
            T={T}
            products={products}
            posts={posts}
            likedPostIds={likedPostIds}
            onToggleProductLike={(id) => {
              updateProductsWithSync((prev) =>
                prev.map((p) => p.id === id ? { ...p, liked: !p.liked } : p)
              );
              showToast('已更新最愛商品');
            }}
            onTogglePostLike={(id) => {
              setLikedPostIds((prev) =>
                prev.includes(id) ? prev.filter((postId) => postId !== id) : [...prev, id]
              );
            }}
            onOpenProductDetail={(id) => {
              setShowFavorites(false);
              setDetailId(id);
            }}
          />

          {/* 新手引導 */}
          <OnboardingModal
            visible={showOnboarding}
            onDone={() => {
              setShowOnboarding(false);
              setHasSeenOnboarding(true);
            }}
          />
        </SafeAreaView>
      </View>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: HEISEI.colors.bg },
  topBar: { marginHorizontal: 16, marginTop: 8, marginBottom: 8, minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  homeTabsScreenCentered: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  homeTitle: { fontSize: 24, fontWeight: '700', color: HEISEI.colors.text, letterSpacing: 1 },
  flatTabScroll: { flexGrow: 0, flexShrink: 0, marginRight: 12, overflow: 'hidden' },
  flatTabRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 20, paddingRight: 8 },
  flatTabItem: { alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 4, minHeight: 38, flexShrink: 0 },
  flatTabTxt: { fontSize: 16, fontWeight: '400', color: '#A89888', includeFontPadding: false },
  flatTabTxtActive: { fontSize: 16, fontWeight: '700', color: HEISEI.colors.text },
  flatTabIndicator: { marginTop: 4, width: 20, height: 2.5, borderRadius: 2, backgroundColor: HEISEI.colors.ink },
  brand: { fontSize: 12, letterSpacing: 1.2, color: HEISEI.colors.textMuted, fontWeight: '500' },
  plusBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  h1: { fontSize: 21, color: HEISEI.colors.text, fontWeight: '700' },
  title: { fontSize: 15, color: HEISEI.colors.text, fontWeight: '600' },
  txt: { fontSize: 14, color: HEISEI.colors.text, fontWeight: '500' },
  sub: { fontSize: 13, color: HEISEI.colors.textMuted, fontWeight: '400' },
  muted: { fontSize: 14, color: HEISEI.colors.textMuted, fontWeight: '400' },
  pillTxt: { fontSize: 12, color: HEISEI.colors.text, fontWeight: '500' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secLabel: { fontSize: 14, fontWeight: '600', color: HEISEI.colors.text, marginTop: 14, marginBottom: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginBottom: 16 },
  dateField: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F5EFE6', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14 },
  dateFieldTxt: { flex: 1, color: HEISEI.colors.text, fontSize: 15, fontWeight: '400' },
  calSelectorRow: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 12 },
  calSelectorBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#F5EFE6', borderRadius: 12, paddingVertical: 10 },
  calSelectorBtnActive: { backgroundColor: HEISEI.colors.ink },
  calSelectorTxt: { fontSize: 15, fontWeight: '700', color: HEISEI.colors.text },
  calPickGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  calPickItem: { width: '31.5%', paddingVertical: 12, borderRadius: 12, backgroundColor: '#F5EFE6', alignItems: 'center', justifyContent: 'center' },
  calPickItemActive: { backgroundColor: HEISEI.colors.ink },
  calPickTxt: { fontSize: 14, fontWeight: '600', color: HEISEI.colors.text },
  calWeekRow: { flexDirection: 'row', marginBottom: 6 },
  calWeekTxt: { width: '14.285%', textAlign: 'center', fontSize: 12, fontWeight: '600', color: HEISEI.colors.textMuted },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calCell: { width: '14.285%', height: 40, alignItems: 'center', justifyContent: 'center' },
  calDayCircle: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  calDayToday: { borderWidth: 1.5, borderColor: HEISEI.colors.ink },
  calDaySelected: { backgroundColor: HEISEI.colors.ink },
  calDayTxt: { fontSize: 14, color: HEISEI.colors.text, fontWeight: '500' },
  photoFrame: { width: 60, height: 60, borderRadius: 12, backgroundColor: '#F3ECE0', overflow: 'hidden' },
  prodTagBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F8F3EB', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, marginTop: 12 },
  input: { backgroundColor: '#F5EFE6', borderRadius: 12, padding: 14, color: HEISEI.colors.text, fontSize: 15, fontWeight: '400' },
  chip: { borderRadius: 12, backgroundColor: '#F3ECE0', paddingVertical: 8, paddingHorizontal: 14, marginRight: 8 },
  chipOn: { backgroundColor: HEISEI.colors.ink },
  specItem: { width: '48.2%', backgroundColor: '#F5EFE6', borderRadius: 12, padding: 12 },
  starBtn: { padding: 4, alignItems: 'center', justifyContent: 'center' },
  navDockOuter: { marginHorizontal: 16, marginBottom: 10, height: 64, borderRadius: 18 },
  navDockInner: { backgroundColor: HEISEI.colors.dock, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingHorizontal: 10, borderRadius: 18 },
  navItem: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  navItemActive: { backgroundColor: '#F3ECE0' },
  photoDrop: { width: 112, height: 136, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: '#D6C9B8', backgroundColor: '#F5EFE6', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  btnCancel: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: '#EFE8DC', alignItems: 'center' },
  btnConfirm: { flex: 1, paddingVertical: 14, borderRadius: 14, backgroundColor: HEISEI.colors.ink, alignItems: 'center' },
  toastWrap: { position: 'absolute', bottom: 84, alignSelf: 'center', backgroundColor: HEISEI.colors.ink, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20, ...HEISEI.shadow },
  toastTxt: { color: '#FFFFFF', fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
});