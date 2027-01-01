import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  Share,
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
import { FloatingOmikuji } from './components/FloatingOmikuji';
import { ProductsScreen } from './screens/ProductsScreen';
import { StatsScreen } from './screens/StatsScreen';
import { getBadgeProgress, applyBadgeHistory, mergeBadgeUnlocks, badgeHistoryKey, parseBadgeHistory } from './src/badgeCatalog';
import { DATA_API, accountRequest, CloudError, normalizeState, localSnapshot, readLocalSync, hydrateAccount, snapshotKey, avatarOf, type Snapshot, type CloudData, type AccountState } from './src/accountSync';
import { useBadgeHistory } from './hooks/useBadgeHistory';
import { RecordsScreen } from './screens/RecordsScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { FavoritesScreen } from './screens/FavoritesScreen';
import LoadingScreen from './components/LoadingScreen';
import { formatPrice, normalizePrice, parsePriceInput } from './src/pricing';
import {
  calculateEffectiveExpiry, getEffectiveExpiry, getOpenedExpiry, getProductDaysLeft,
  hasCompleteExpiry, isProductExpiring, isValidDate, parsePaoMonths, productStatusLabel,
  taipeiToday, validateExpiry, withEffectiveExpiry,
} from './src/productExpiry';
import type { ProductTab } from './src/productExpiry';

type AppProduct = Product & { useCount?: number };
type ModalType = 'none' | 'productForm' | 'addCat' | 'expiry';
const avatarStorageKey = (email:string) => 'NOVERDUE_PROFILE_AVATAR_' + (email || 'GUEST');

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
const isProductExpired = (p: AppProduct) => getProductDaysLeft(p) < 0;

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
  unopenedExpiry: '',
  paoMonths: null,
  openedAt: '',
  photo: '',
  notes: '',
  status: 'unopened',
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

  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  const [products, setProducts] = useState<AppProduct[]>([]);
  const [usageLogs, setUsageLogs] = useState<Record<string, string[]>>({});
  const [categories, setCategories] = useState<string[]>(DEFAULT_CATEGORIES);
  const [collections, setCollections] = useState<string[]>(['全部', '日常必備', '底妝精選', '晚間修護']);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [showProfileWifi, setShowProfileWifi] = useState(false);
  const [sub, setSub] = useState<{
    home: 'community' | 'recommend';
    prod: ProductTab;
    rec: 'mine' | 'badges' | 'charts';
  }>({ home: 'community', prod: 'all', rec: 'mine' });

  const [modal, setModal] = useState<ModalType>('none');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showFavorites, setShowFavorites] = useState(false);
  const [hasSeenOnboarding, setHasSeenOnboarding] = useState(false);
  const [form, setForm] = useState(blankProduct());
  const [priceInput, setPriceInput] = useState('');
  const [paoInput, setPaoInput] = useState('');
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
  const [dateTarget, setDateTarget] = useState<'unopenedExpiry' | 'openedAt'>('unopenedExpiry');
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

  const openDatePicker = (field: 'unopenedExpiry' | 'openedAt') => {
    Keyboard.dismiss();
    const selected = form[field];
    const base = isValidDate(selected) ? new Date(selected + 'T00:00:00') : new Date();
    setDateTarget(field);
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
    api: DATA_API,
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

  const [sessionToken, setSessionToken] = useState<string|null>(null);
  const [cloudStatus, setCloudStatus] = useState('訪客模式');
  const [reloadBusy,setReloadBusy]=useState(false);
  const reloading=useRef(false);
  const [cloudBadgeIds, setCloudBadgeIds] = useState<string[]>([]);
  const [avatar, setAvatar] = useState<string|null>(null);
  const loginBusy = useRef(false);
  const fetchGoogleUserInfo = async (token: string) => {
    if(loginBusy.current) return;
    loginBusy.current=true;
    try {
      // Preserve the teammate's separate Google login service.
      const res=await fetch('https://noverdue-render-api.onrender.com/api/auth/google',{
        method:'POST',headers:{Authorization:'Bearer '+token},
      });
      const data=await res.json();
      if(!res.ok||!data.success||typeof data.user?.email!=='string') throw new Error('Google 登入服務未完成驗證');
      const session=await accountRequest<{success:true;sessionToken:string;user:{email:string;name:string}}>('/api/auth/session',token,{});
      if(!session.sessionToken || session.user.email.toLowerCase()!==data.user.email.trim().toLowerCase()) throw new Error('兩個後端驗證的帳號不一致');
      setLoadedStorageKey(null);
      setSessionToken(session.sessionToken);
      setAuth(a=>({...a,logged:true,email:session.user.email,name:data.user.name||session.user.name,pass:'',api:DATA_API}));
    } catch(error) {
      Alert.alert('登入失敗',error instanceof Error?error.message:'無法取得 Google 帳號資料，請稍後再試');
    } finally {loginBusy.current=false;}
  };

  const storageKey = auth.logged && auth.email ? `NOVERDUE_DATA_${auth.email.trim().toLowerCase()}` : 'NOVERDUE_DATA_GUEST';
  const isLoaded = loadedStorageKey === storageKey;
  const accountDataQueue = useRef<Promise<void>>(Promise.resolve());
  const cloudQueue = useRef<Promise<void>>(Promise.resolve());
  const queuedCloudRequests=useRef(0);
  const syncMeta = useRef<{key:string;revision:number|null;ack:string|null;conflict:boolean; cacheBlocked?:boolean}>({key:'',revision:null,ack:null,conflict:false});
  const activeAccount = useRef({ key: storageKey, ready: isLoaded, token:sessionToken });
  activeAccount.current = { key: storageKey, ready: isLoaded && !reloadBusy, token:sessionToken };
  // Async community/product actions from one account must not mutate another.
  const accountStillActive=()=>activeAccount.current.key===storageKey && activeAccount.current.ready && activeAccount.current.token===sessionToken;
  const scopedLiked:React.Dispatch<React.SetStateAction<string[]>>=value=>{
    if(accountStillActive()) setLikedPostIds(prev=>accountStillActive()?(typeof value==='function'?value(prev):value):prev);
  };
  const scopedMyPosts:React.Dispatch<React.SetStateAction<string[]>>=value=>{
    if(accountStillActive()) setMyPostIds(prev=>accountStillActive()?(typeof value==='function'?value(prev):value):prev);
  };
  const [wifiForm, setWifiForm] = useState({ ssid: '', password: '' });
  const [wifiUpdating, setWifiUpdating] = useState(false);
  const [wifiStatusText, setWifiStatusText] = useState('輸入 2.4GHz Wi-Fi 帳密以遠端切換收納盒網路');

  const checked = lastCheckInDate === getTodayStr();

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
            const list: ProductTab[] = ['all', 'unopened', 'using', 'finished', 'expiring', 'collections'];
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

  // Load the local account cache and the authenticated cloud snapshot once.
  const applySnapshot = (snapshot: Snapshot) => {
    const d=snapshot.accountState;
    setProducts(snapshot.products);
    setUsageLogs(pruneUsageLogs(d.usageLogs));
    setCollections(d.collections); setCategories(d.categories);
    setBonus(d.bonus); setLastCheckInDate(d.lastCheckInDate); setStreak(d.streak);
    setLikedPostIds(d.likedPostIds); setMyPostIds(d.myPostIds); setUsedExpKeys(d.usedExpKeys);
    setHasSeenOnboarding(d.hasSeenOnboarding);
    setCloudBadgeIds(d.badgeIds); setAvatar(d.avatar);
  };
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const email = auth.logged ? auth.email.trim().toLowerCase() : '';
    const token = sessionToken;
    syncMeta.current={key:storageKey,revision:null,ack:null,conflict:false};
    setCloudStatus(email?'正在讀取雲端資料…':'訪客模式');
    (async () => {
      let raw: Record<string,unknown> = {};
      let rawText: string|null=null;
      let cachedAvatar: string|null=null;
      let localBadges: string[]=[];
      let cacheReadable=true;
      try {
        await accountDataQueue.current;
        const cache = await AsyncStorage.multiGet([storageKey,badgeHistoryKey(storageKey),avatarStorageKey(email)]);
        rawText=cache[0][1];
        if(rawText){const parsed=JSON.parse(rawText);if(!parsed || typeof parsed!=='object' || Array.isArray(parsed)) throw new Error('快取格式錯誤'); raw=parsed;}
        localBadges=parseBadgeHistory(cache[1][1]);
        cachedAvatar=avatarOf(cache[2][1]);
      } catch(error){cacheReadable=false; console.warn('[Account cache read]',error);}
      const local=localSnapshot(raw,cachedAvatar,localBadges);
      const meta=readLocalSync(raw);
      let cloud:CloudData|null=null;
      if(email && token){
        try {cloud=await accountRequest<CloudData>('/api/data',token,undefined,controller.signal);}
        catch(error){console.warn('[Cloud read]',error instanceof Error?error.message:'failed');}
      }
      if(!active) return;
      const result=hydrateAccount(local,meta,cloud);
      // Before the first migration, preserve the legacy cache byte-for-byte.
      if(email && cloud && cloud.accountState===null && rawText && meta.revision===null){
        try {
          const backupKey=storageKey+'_PRE_V3_BACKUP';
          if(await AsyncStorage.getItem(backupKey)===null) await AsyncStorage.setItem(backupKey,rawText);
        } catch {cacheReadable=false;}
      }
      if(!active) return;
      syncMeta.current={key:storageKey,revision:result.revision,ack:result.ack,conflict:result.conflict||!cacheReadable,cacheBlocked:!cacheReadable};
      setDetailId(null);setReviewTarget(null);setModal('none');setShowFavorites(false);
      applySnapshot(result.snapshot);
      setShowOnboarding(!email && !result.snapshot.accountState.hasSeenOnboarding);
      setCloudStatus(!email?'訪客模式':!cacheReadable?'本機資料讀取失敗，已暫停同步':result.conflict?'同步衝突：已保留本機資料':result.offline?'離線：資料保留在本機':'已讀取雲端資料');
      setLoadedStorageKey(storageKey);
    })().catch(error=>{
      if(!active) return;
      console.warn('[Account load]',error);
      syncMeta.current={key:storageKey,revision:null,ack:null,conflict:true,cacheBlocked:true};
      setCloudStatus('讀取失敗，已停止同步，請重新登入');
      // A failed read is not permission to use another account's in-memory data.
      applySnapshot(localSnapshot({},null,[]));
      setLoadedStorageKey(storageKey);
    });
    return ()=>{active=false;controller.abort();};
  }, [storageKey, sessionToken]);

  const productsRef = useRef(products);
  const usedExpKeysRef = useRef(usedExpKeys);
  useEffect(() => { productsRef.current = products; }, [products]);
  useEffect(() => { usedExpKeysRef.current = usedExpKeys; }, [usedExpKeys]);

  // Firebase Realtime Database 智慧收納盒即時監聽
  useEffect(() => {
    if (!isLoaded) return;
    const accountKey = storageKey;
    let subscribed = true;
    const stillActive = () => subscribed && activeAccount.current.ready && activeAccount.current.key === accountKey && activeAccount.current.token === sessionToken;
    const boxRef = ref(rtdb, '/');
    const unsubscribe = onValue(
      boxRef,
      async (snapshot) => {
        if (!stillActive()) return;
        const rawData = snapshot.val();
        if (!rawData || typeof rawData !== 'object') return;
        const zonesSource = rawData.cabinet || rawData.zones || rawData.box || rawData;
        const rawSynced = await AsyncStorage.getItem(LAST_SYNCED_CYCLES_KEY);
        if (!stillActive()) return;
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

        if (!stillActive()) return;
        if (pendingUpdates.length > 0) {
          const today = getTodayStr();
          setUsageLogs((prev) => {
            const list = [...(prev[today] || [])];
            pendingUpdates.forEach((u) => {
              for (let k = 0; k < u.diff; k++) list.push(u.productId);
            });
            return pruneUsageLogs({ ...prev, [today]: list });
          });

          const keys = pendingUpdates.map(u => `use_${u.productId}_${today}`);
          const newKeys = [...new Set(keys)].filter(k=>!usedExpKeysRef.current.includes(k));
          if(newKeys.length){
            usedExpKeysRef.current=[...usedExpKeysRef.current,...newKeys];
            setUsedExpKeys(prev=>[...new Set([...prev,...newKeys])]);
            setBonus(b=>b+5*newKeys.length);
          }
          setProducts(prev=>prev.map(p=>{
            const hit=pendingUpdates.find(u=>u.productId===p.id);
            return hit?{...p,useCount:(p.useCount||0)+hit.diff}:p;
          }));
          showToast('收納盒拿取紀錄已更新');
        }
      },
      (error) => console.error('[Firebase RTDB 監聽錯誤]:', error)
    );
    return () => { subscribed = false; unsubscribe(); };
  }, [isLoaded, storageKey, sessionToken]);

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
  // Local email/password form was not a real authentication mechanism.
  const handleLogin = () => Alert.alert('請使用 Google 登入', '帳號雲端同步需要經過 Google 身分驗證。');
  const updateProductsWithSync = (updater: (prev: AppProduct[]) => AppProduct[]) => {
    if(accountStillActive()) setProducts(prev=>accountStillActive()?updater(prev).map(p=>withEffectiveExpiry(p)):prev);
  };

  const openProductForm = (target?: AppProduct, markOpened = false) => {
    setEditingId(target ? target.id : null);
    const price = normalizePrice(target?.price);
    setPriceInput(price === null ? '' : String(price));
    const pao = parsePaoMonths(target?.paoMonths);
    setPaoInput(pao === null ? '' : String(pao));
    setShowDatePicker(false);
    const next = target ? { ...target } : blankProduct(activeCat !== '全部' ? activeCat : categories[0] || '口紅');
    setForm(markOpened ? { ...next, status: 'using', openedAt: taipeiToday() } : next);
    setModal('productForm');
  };

  const changeFormStatus = (status: 'unopened' | 'using') => {
    if (form.status === status || form.status === 'finished') return;
    const apply = () => setForm((prev) => ({
      ...prev, status, openedAt: status === 'unopened' ? '' : prev.openedAt || '',
    }));
    if (status === 'unopened' && editingId && products.find((p) => p.id === editingId)?.status === 'using') {
      Alert.alert('更正為未開封？', '僅在原本的開封狀態登記錯誤時使用。儲存後會清除原開封日期。', [
        { text: '取消', style: 'cancel' }, { text: '確認更正', onPress: apply },
      ]);
    } else apply();
  };
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const uploadProductPhoto = async (uri: string): Promise<string> => {
    if (!uri || /^https:\/\//i.test(uri)) return uri;

    if(!sessionToken) throw new Error('請重新登入 Google');
    const FileSystem = require('expo-file-system/legacy');

    const response = await FileSystem.uploadAsync(
      DATA_API + '/api/images/upload',
      uri,
      {
        fieldName: 'image',
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        mimeType: 'image/jpeg',
        parameters: {},
        headers: { Authorization: 'Bearer ' + sessionToken },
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
    const expiryForm = { ...form, paoMonths: parsePaoMonths(paoInput) };
    // Old finished records may be retained as history without inventing dates.
    const legacyFinished = !!editingId && form.status === 'finished' &&
      !form.unopenedExpiry && !paoInput.trim() && !form.openedAt;
    const error = legacyFinished ? null : validateExpiry(expiryForm);
    if (error) return Alert.alert('請確認商品效期', error);
    let nextForm = { ...(legacyFinished ? form : withEffectiveExpiry(expiryForm)), price };
    if (nextForm.photo && !/^https:\/\//i.test(nextForm.photo)) {
      if (!auth.logged) return Alert.alert('請先登入', '雲端圖片上傳需要先登入 Google 帳號。');
      const photoAccount=storageKey;
      setUploadingPhoto(true);
      try { nextForm.photo = await uploadProductPhoto(nextForm.photo); }
      catch (error: any) { setUploadingPhoto(false); return Alert.alert('圖片未上傳', error.message || '請檢查網路及後端設定後重試，商品尚未儲存。'); }
      setUploadingPhoto(false);
      if(activeAccount.current.key!==photoAccount || !accountStillActive()) return;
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
  const pending = products.filter((p) => isProductExpiring(p)).sort((a, b) => getProductDaysLeft(a) - getProductDaysLeft(b));
  const expiryPreviewForm = { ...form, paoMonths: parsePaoMonths(paoInput) };
  const previewExpiry = calculateEffectiveExpiry(expiryPreviewForm);
  const previewOpenedExpiry = getOpenedExpiry(expiryPreviewForm);
  const rated = products.filter((p) => typeof p.rating === 'number');
  const avg = rated.length
    ? (rated.reduce((sum, p) => sum + (p.rating || 0), 0) / rated.length).toFixed(1)
    : '0.0';

  const badgeProgress = useMemo(() => getBadgeProgress({
    products, categories, defaultCategories: DEFAULT_CATEGORIES, usageLogs, myPostIds, likedPostIds,
  }), [products, categories, usageLogs, myPostIds, likedPostIds]);
  const eligibleBadgeIds = useMemo(() => badgeProgress.filter(b => b.isUnlocked).map(b => b.id), [badgeProgress]);
  const badgeHistory = useBadgeHistory(storageKey, isLoaded, eligibleBadgeIds, cloudBadgeIds);
  const badges = useMemo(() => applyBadgeHistory(badgeProgress, badgeHistory.ids), [badgeProgress, badgeHistory.ids]);

  // Store one complete snapshot, after the matching badge history has loaded.
  const snapshot = useMemo<Snapshot>(() => ({
    products, accountState: normalizeState({
      usageLogs, collections, categories, bonus, lastCheckInDate, streak, likedPostIds, myPostIds,
      usedExpKeys, hasSeenOnboarding, badgeIds: badgeHistory.ids, avatar,
    }),
  }), [products, usageLogs, collections, categories, bonus, lastCheckInDate, streak, likedPostIds, myPostIds, usedExpKeys, hasSeenOnboarding, badgeHistory.ids, avatar]);
  const latestSnapshot = useRef({key:storageKey,snapshot,ready:false,token:sessionToken});
  latestSnapshot.current={key:storageKey,snapshot,ready:isLoaded && badgeHistory.ready,token:sessionToken};

  const persistSnapshot = (key:string, value:Snapshot, revision:number|null, pending:boolean) => {
    const {avatar:localAvatar,...fields}=value.accountState;
    const email=key==='NOVERDUE_DATA_GUEST'?'':key.slice('NOVERDUE_DATA_'.length);
    const payload=JSON.stringify({products:value.products,...fields,_sync:{revision,pending}});
    const write=accountDataQueue.current.then(()=>AsyncStorage.multiSet([[key,payload],[avatarStorageKey(email),localAvatar||'']]));
    accountDataQueue.current=write.catch(error=>console.warn('[Account cache write]',error));
    return write;
  };

  // Serialize requests, including changes made while a previous request was in flight.
  const flushCloud = (manual=false):Promise<boolean> => {
    const key=storageKey;
    const token=sessionToken;
    const stillCurrent=()=>latestSnapshot.current.key===key && latestSnapshot.current.token===token && latestSnapshot.current.ready && !reloading.current;
    if(!token || !auth.logged || !stillCurrent()) return Promise.resolve(false);
    if(!manual && queuedCloudRequests.current>0) return Promise.resolve(false);
    const run=async():Promise<boolean>=>{
      if(!stillCurrent()) return false;
      let base=syncMeta.current;
      if(base.key!==key || base.conflict){
        if(manual) setCloudStatus('同步已暫停，請備份後重新讀取雲端或重新登入');
        return false;
      }
      if(base.revision===null){
        if(!manual) return false;
        try {
          const cloud=await accountRequest<CloudData>('/api/data',token);
          if(!stillCurrent()) return false;
          if(cloud.products!==null || cloud.accountState!==null || cloud.revision!==0){
            syncMeta.current={...base,conflict:true};
            setCloudStatus('雲端已有資料且本機版本未知，請先備份再讀取雲端');
            return false;
          }
          // Known empty, new account only. Never overwrite existing cloud records.
          base={...base,revision:cloud.revision};
          syncMeta.current=base;
        } catch {if(stillCurrent())setCloudStatus('尚未取得雲端版本，請稍後重試');return false;}
      }
      const revision=base.revision;
      if(revision===null) return false;
      const sent=latestSnapshot.current.snapshot;
      const signature=snapshotKey(sent);
      if(base.ack===signature) {
        if(!manual) return true;
        try{
          const cloud=await accountRequest<CloudData>('/api/data',token);
          if(!stillCurrent()) return false;
          if(cloud.revision!==base.revision){syncMeta.current={...base,conflict:true};setCloudStatus('雲端有更新版本，請重新讀取雲端');return false;}
          setCloudStatus('已同步至雲端');return true;
        }catch{if(stillCurrent())setCloudStatus('目前無法確認雲端版本，請稍後重試');return false;}
      }
      try {
        // If local persistence failed, do not pretend this snapshot was saved offline.
        await persistSnapshot(key,sent,revision,true);
      } catch {if(stillCurrent()) setCloudStatus('本機儲存失敗，未送出同步');return false;}
      if(!stillCurrent()) return false;
      setCloudStatus('同步中…');
      try {
        const d=await accountRequest<{success:true;revision:number;accountState:AccountState}>('/api/sync',token,
          {revision,products:sent.products,accountState:sent.accountState});
        if(!stillCurrent()) return false;
        if(d.revision!==revision+1) throw new Error('後端版本回應不正確');
        syncMeta.current={key,revision:d.revision,ack:signature,conflict:false};
        // The backend may preserve monotonic history already present on the server.
        const remote=normalizeState(d.accountState);
        setCloudBadgeIds(prev=>mergeBadgeUnlocks(prev,remote.badgeIds));
        setUsedExpKeys(prev=>{const ids=[...new Set([...prev,...remote.usedExpKeys])];return ids.length===prev.length?prev:ids;});
        setBonus(prev=>Math.max(prev,remote.bonus));
        if(remote.hasSeenOnboarding) setHasSeenOnboarding(true);
        const latest=latestSnapshot.current.snapshot;
        const pending=snapshotKey(latest)!==signature;
        await persistSnapshot(key,latest,d.revision,pending);
        if(stillCurrent()) setCloudStatus(pending?'尚有變更，等待同步':'已同步至雲端');
        return !pending;
      } catch(error){
        if(!stillCurrent()) return false;
        if(error instanceof CloudError && error.status===409) {
          syncMeta.current={...syncMeta.current,conflict:true};
          setCloudStatus('同步衝突：本機資料已保留，未覆蓋雲端');
        } else if(error instanceof CloudError && error.status===401){
          syncMeta.current={...syncMeta.current,conflict:true};
          setCloudStatus('登入已過期，本機資料已保留，請登出後重新登入');
        } else {
          setCloudStatus('同步未完成：資料已保留在本機');
        }
        return false;
      }
    };
    queuedCloudRequests.current+=1;
    const task=cloudQueue.current.then(run).finally(()=>{queuedCloudRequests.current-=1;});
    cloudQueue.current=task.then(()=>{},()=>{});
    return task;
  };
  useEffect(()=>{
    if(!isLoaded || !badgeHistory.ready) return;
    const base=syncMeta.current;
    if(base.key!==storageKey || base.cacheBlocked) return;
    const pending=!!sessionToken && base.ack!==snapshotKey(snapshot);
    // Persist even when no network is available. Never write under another account's key.
    void persistSnapshot(storageKey,snapshot,base.revision,pending).catch(()=>{if(accountStillActive()) setCloudStatus('本機儲存失敗，請勿清除 App 資料');});
    if(!sessionToken || base.conflict || base.revision===null || !pending) return;
    const timer=setTimeout(()=>{void flushCloud();},650);
    return ()=>clearTimeout(timer);
  },[snapshot,isLoaded,badgeHistory.ready,storageKey,sessionToken]);
  useEffect(()=>{
    if(!sessionToken || !isLoaded) return;
    const timer=setInterval(()=>{
      const base=syncMeta.current;
      if(!base.conflict && base.revision!==null && latestSnapshot.current.ready && base.ack!==snapshotKey(latestSnapshot.current.snapshot)) void flushCloud();
    },25000);
    return ()=>clearInterval(timer);
  },[sessionToken,isLoaded,storageKey]);

  const reloadCloud = () => {
    if(!auth.logged || !sessionToken) return;
    Alert.alert('重新讀取雲端版本？','會先保存目前本機資料的備份；重新載入後改用雲端資料。未同步的本機修改不會自動合併。',[
      {text:'取消',style:'cancel'},
      {text:'備份並讀取',onPress:async()=>{
        const key=storageKey, token=sessionToken;
        if(reloading.current) return;
        reloading.current=true;setReloadBusy(true);
        const previous=syncMeta.current;
        try {
          await cloudQueue.current;
          if(latestSnapshot.current.key!==key || latestSnapshot.current.token!==token) return;
          const current=latestSnapshot.current.snapshot;
          const backup=key+'_CONFLICT_BACKUP_'+Date.now();
          if(previous.cacheBlocked){
            const raw=await AsyncStorage.getItem(key);
            const rawBadges=await AsyncStorage.getItem(badgeHistoryKey(key));
            if(raw!==null) await AsyncStorage.setItem(backup+'_RAW',raw);
            if(rawBadges!==null) await AsyncStorage.setItem(backup+'_BADGES_RAW',rawBadges);
          }
          const {avatar:backupAvatar,...fields}=current.accountState;
          await AsyncStorage.multiSet([[backup,JSON.stringify({products:current.products,...fields})],[backup+'_AVATAR',backupAvatar||''],[key+'_LATEST_BACKUP',backup]]);
          const cloud=await accountRequest<CloudData>('/api/data',token);
          if(latestSnapshot.current.key!==key || latestSnapshot.current.token!==token) return;
          const result=hydrateAccount(localSnapshot({},null,current.accountState.badgeIds),{revision:null,pending:false},cloud);
          // The user explicitly requested recovery and the original bytes have
          // already been backed up. Repair only malformed badge storage.
          if(previous.cacheBlocked){
            const rawBadges=await AsyncStorage.getItem(badgeHistoryKey(key));
            try{parseBadgeHistory(rawBadges);}catch{
              await AsyncStorage.setItem(badgeHistoryKey(key),JSON.stringify(result.snapshot.accountState.badgeIds));
            }
          }
          syncMeta.current={key,revision:result.revision,ack:result.ack,conflict:false};
          setDetailId(null);setReviewTarget(null);setModal('none');setShowFavorites(false);
          applySnapshot(result.snapshot);
          setCloudStatus('已讀取雲端資料，本機舊版本已備份');
        } catch {syncMeta.current=previous;Alert.alert('重新讀取失敗','本機資料沒有被覆蓋，請稍後重試。');}
        finally {reloading.current=false;setReloadBusy(false);}
      }}
    ]);
  };
  const exportPreviousBackup = async () => {
    try {
      const pointer=await AsyncStorage.getItem(storageKey+'_LATEST_BACKUP');
      const key=pointer||storageKey+'_PRE_V3_BACKUP';
      const raw=await AsyncStorage.getItem(key);
      if(!raw) return Alert.alert('尚無舊版本備份','這台裝置沒有先前的移轉或衝突備份。');
      const previousAvatar=pointer?await AsyncStorage.getItem(key+'_AVATAR'):null;
      const originalRawCache=pointer?await AsyncStorage.getItem(key+'_RAW'):null;
      const originalRawBadgeHistory=pointer?await AsyncStorage.getItem(key+'_BADGES_RAW'):null;
      if(!accountStillActive()) return;
      Alert.alert('匯出私人舊版本','含有私人帳號資料，請保存在自己的裝置，不要公開分享。',[
        {text:'取消',style:'cancel'},
        {text:'匯出',onPress:()=>{if(accountStillActive()) void Share.share({message:JSON.stringify({data:JSON.parse(raw),avatar:previousAvatar,originalRawCache,originalRawBadgeHistory})});}}
      ]);
    } catch {Alert.alert('備份讀取失敗','原本的備份未被刪除。');}
  };
  const syncBackend = async (path:'/api/sync'|'/api/test-notify')=>{
    if(!sessionToken || !auth.logged) return Alert.alert('請先使用 Google 登入');
    const ok=await flushCloud(true);
    if(!ok) return Alert.alert('尚未完成雲端同步','請查看帳號頁的同步狀態。若有衝突，先備份再重新讀取雲端。');
    if(path==='/api/sync') return Alert.alert('同步完成','帳號資料已保存至 MongoDB。');
    try {const d=await accountRequest<{success:true;message:string}>('/api/test-notify',sessionToken,{}); Alert.alert('提醒測試',d.message);}
    catch(error){Alert.alert('寄信測試失敗',error instanceof Error?error.message:'請稍後重試');}
  };
  const logout = async () => {
    const key=storageKey, token=sessionToken;
    if(latestSnapshot.current.key===key && latestSnapshot.current.ready){
      const base=syncMeta.current;
      if(base.cacheBlocked){setSessionToken(null);setAuth(a=>({...a,logged:false,email:'',name:'',pass:''}));if(token) void accountRequest('/api/auth/logout',token,{}).catch(()=>{});return;}
      try {await persistSnapshot(key,latestSnapshot.current.snapshot,base.revision,base.ack!==snapshotKey(latestSnapshot.current.snapshot));}
      catch {return Alert.alert('登出前儲存失敗','請先重試儲存或匯出備份，避免遺失本機變更。');}
    }
    setLoadedStorageKey(null);
    setSessionToken(null);
    setAuth(a=>({...a,logged:false,email:'',name:'',pass:''}));
    if(token) void accountRequest('/api/auth/logout',token,{}).catch(()=>{});
  };

  const unlocked = badges.filter((b) => b.isUnlocked).length;
  const exp = products.length * 15 + finished.length * 30 + unlocked * 25 + bonus;
  const lv = Math.floor(exp / 100) + 1;


  if (showSplash) {
    return (
      <LoadingScreen
        progress={splashProgress}
        isFinished={splashFinished}
        onFinish={() => setShowSplash(false)}
      />
    );
  }

  if (!isLoaded || reloadBusy) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, backgroundColor: T.bg }}>
          <ActivityIndicator size="large" color={T.btnBg} />
          <Text style={{ color: T.text }}>{reloadBusy?'正在備份並讀取雲端…':'正在讀取帳號資料…'}</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if(auth.logged && syncMeta.current.cacheBlocked){
    return (
      <SafeAreaProvider>
        <SafeAreaView style={{flex:1,justifyContent:'center',padding:24,gap:18,backgroundColor:T.bg}}>
          <Text style={{fontSize:20,fontWeight:'600',color:T.text}}>本機資料讀取失敗</Text>
          <Text style={{color:T.sub,lineHeight:22}}>為避免覆蓋既有資料，已暫停修改和同步。請先保存備份，或登出再試。</Text>
          <Pressable onPress={reloadCloud} style={{padding:14,borderRadius:12,backgroundColor:T.btnBg}}>
            <Text style={{color:T.btnText,textAlign:'center'}}>備份並重新讀取雲端</Text>
          </Pressable>
          <Pressable onPress={logout} style={{padding:14,borderRadius:12,backgroundColor:T.inputBg}}>
            <Text style={{color:T.text,textAlign:'center'}}>登出帳號</Text>
          </Pressable>
        </SafeAreaView>
      </SafeAreaProvider>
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
                <FlatTabs<ProductTab>
                  T={T}
                  items={[['all', '全部'], ['unopened', '未開封'], ['using', '使用中'], ['finished', '已空瓶'], ['expiring', '快到期'], ['collections', '收藏集']]}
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

            <View style={{ flex: 1 }}>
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
                    setLikedPostIds={scopedLiked}
                    myPostIds={myPostIds}
                    setMyPostIds={scopedMyPosts}
                    commLoading={commLoading}
                    currentLevel={lv}
                    onFetchPosts={fetchCommunityPosts}
                    onNavigateTab={(nextTab, subProd) => {
                      if (subProd) setSub((v) => ({ ...v, prod: subProd }));
                      setTab(nextTab);
                    }}
                    onOpenProductDetail={(id) => setDetailId(id)}
                    onGoAdd={() => openProductForm()}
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
                    setLikedPostIds={scopedLiked}
                    myPostIds={myPostIds}
                    setMyPostIds={scopedMyPosts}
                    commLoading={commLoading}
                    currentLevel={lv}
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
                    cloudStatus={cloudStatus}
                    onReloadCloud={reloadCloud}
                    onExportPreviousBackup={exportPreviousBackup}
                    onLogout={logout}
                    avatarUri={avatar}
                    onAvatarChange={setAvatar}
                    accountBackup={snapshot}
                    onShowOnboarding={() => setShowOnboarding(true)}
                    products={products}
                    usageLogs={usageLogs}
                    collections={collections}
                    categories={categories}
                    finishedCount={finished.length}
                    unlockedCount={unlocked}
                    lv={lv}
                    {...({ themeMode, T, onChangeTheme: toggleThemeMode } as any)}
                  />
                )}
              </ScrollView>
            </KeyboardAvoidingView>
            {tab === 'dashboard' && <FloatingOmikuji
              using={using}
              onOpenProduct={(id) => setDetailId(id)}
              onGoAdd={() => openProductForm()}
            />}
            </View>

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
            keyboardAware
            title={`✦ ${editingId ? '編輯商品' : '新增商品'}`}
          >
            <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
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
                </View>
              </View>
              <Text style={s.secLabel}>商品狀態</Text>
              {form.status === 'finished' ? (
                <Text style={s.txt}>已空瓶（保留歷史紀錄）</Text>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(['unopened', 'using'] as const).map((status) => (
                    <Pressable key={status} onPress={() => changeFormStatus(status)}
                      accessibilityRole="button" accessibilityState={{ selected: form.status === status }}
                      style={[s.chip, form.status === status && s.chipOn]}>
                      <Text style={[s.pillTxt, form.status === status && { color: '#FFFFFF' }]}>
                        {status === 'using' ? '使用中（已開封）' : '未開封'}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {!!editingId && !hasCompleteExpiry(form) && (
                <Text style={[s.sub, { marginTop: 8 }]}>
                  舊商品原效期：{getEffectiveExpiry(form) || '未設定'}。{form.status === 'finished' ? '可保留舊空瓶紀錄，或補齊效期。' : '請補齊包裝效期、開封後月數及適用的開封日期。'}
                </Text>
              )}
              <Text style={s.secLabel}>未開封有效期限（必填）</Text>
              <Pressable onPress={() => openDatePicker('unopenedExpiry')} style={s.dateField}>
                <Ionicons name="calendar-outline" size={18} color={HEISEI.colors.textMuted} />
                <Text style={[s.dateFieldTxt, !form.unopenedExpiry && { color: HEISEI.colors.textMuted }]}>
                  {form.unopenedExpiry || '選擇包裝標示的有效期限'}
                </Text>
              </Pressable>
              <Text style={s.secLabel}>開封後可使用月數（必填）</Text>
              <TextInput
                accessibilityLabel="開封後可使用月數"
                value={paoInput}
                onChangeText={setPaoInput}
                keyboardType="number-pad"
                placeholder="例如 12（12M）"
                placeholderTextColor={HEISEI.colors.textMuted}
                style={s.input}
              />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                {[3, 6, 12, 18, 24, 36].map((n) => (
                  <Pressable key={n} onPress={() => setPaoInput(String(n))}
                    style={[s.chip, parsePaoMonths(paoInput) === n && s.chipOn]}>
                    <Text style={[s.pillTxt, parsePaoMonths(paoInput) === n && { color: '#FFFFFF' }]}>{n}M</Text>
                  </Pressable>
                ))}
              </View>
              {form.status !== 'unopened' && (
                <>
                  <Text style={s.secLabel}>實際開封日期{form.status === 'using' ? '（必填）' : '（選填）'}</Text>
                  <Pressable onPress={() => openDatePicker('openedAt')} style={s.dateField}>
                    <Ionicons name="calendar-outline" size={18} color={HEISEI.colors.textMuted} />
                    <Text style={[s.dateFieldTxt, !form.openedAt && { color: HEISEI.colors.textMuted }]}>
                      {form.openedAt || '選擇實際開封日'}
                    </Text>
                  </Pressable>
                </>
              )}
              <View style={[s.prodTagBox, { marginTop: 12, alignItems: 'flex-start' }]}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={s.sub}>開封後到期日：{form.status === 'unopened' ? '尚未開始計算' : previewOpenedExpiry || '待計算'}</Text>
                  <Text style={s.title}>實際到期日：{previewExpiry || '待填寫'}</Text>
                  {form.status !== 'finished' && !!previewExpiry && getProductDaysLeft(expiryPreviewForm) < 0 && <Text style={[s.sub, { color: HEISEI.colors.danger }]}>此商品已超過實際到期日。</Text>}
                  <Text style={s.sub}>{form.status === 'finished' ? '已空瓶不會發送效期提醒。' : '未開封依包裝效期提醒；開封後取兩個日期較早者。'}</Text>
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
          <CenterModal visible={showDatePicker} onClose={() => setShowDatePicker(false)} title={dateTarget === 'openedAt' ? '選擇實際開封日期' : '選擇未開封有效期限'} rightLabel="取消">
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
                    const isSelected = form[dateTarget] === dateStr;
                    const isToday = taipeiToday() === dateStr;
                    const disabled = dateTarget === 'openedAt' && dateStr > taipeiToday();
                    return (
                      <Pressable
                        key={dateStr}
                        disabled={disabled}
                        onPress={() => {
                          setForm((prev) => ({ ...prev, [dateTarget]: dateStr }));
                          setShowDatePicker(false);
                        }}
                        style={[s.calCell, disabled && { opacity: 0.3 }]}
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
                  setForm((prev) => ({ ...prev, [dateTarget]: '' }));
                  setShowDatePicker(false);
                }}
                style={[s.btnCancel, { paddingVertical: 11 }]}
              >
                <Text style={s.sub}>清除日期</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setForm((prev) => ({ ...prev, [dateTarget]: taipeiToday() }));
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
                  const daysLeft = getProductDaysLeft(p);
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
                          效期 {getEffectiveExpiry(p)} · {productStatusLabel(p.status)}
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
          <SheetModal visible={!!detail} onClose={handleCloseDetail} title="商品詳情" bg={HEISEI.colors.bgSoft} fillHeight>
            {detail && (
              <ScrollView style={{ flex: 1, minHeight: 0 }} nestedScrollEnabled showsVerticalScrollIndicator>
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.brand}>{detail.brand} / {detail.zone}</Text>
                    <Text style={s.h1}>{detail.name}</Text>
                  </View>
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
                      ['狀態', productStatusLabel(detail.status)],
                      ['未開封有效期限', detail.unopenedExpiry || '待補'],
                      ['開封後可使用', parsePaoMonths(detail.paoMonths) ? `${detail.paoMonths} 個月` : '待補'],
                      ['實際開封日期', detail.status === 'unopened' ? '尚未開封' : detail.openedAt || '未記錄'],
                      ['開封後到期日', detail.status === 'unopened' ? '尚未開始' : getOpenedExpiry(detail) || '待計算'],
                      [hasCompleteExpiry(detail) ? '實際到期日' : '原有效期限', getEffectiveExpiry(detail) || '未設定'],
                      ['累計使用', `${detail.useCount || 0} 次`],
                    ] as [string, string][]
                  ).map(([k, v]) => (
                    <View key={k} style={s.specItem}>
                      <Text style={s.sub}>{k}</Text>
                      <Text style={s.txt}>{v}</Text>
                    </View>
                  ))}
                </View>
                {!hasCompleteExpiry(detail) && detail.status !== 'finished' && <Text style={[s.sub, { marginBottom: 8 }]}>此為舊商品，仍沿用原有效期限提醒；請編輯補齊雙效期。</Text>}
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
                  {detail.status === 'unopened' && (
                    <CandyButton small tone="melon" label="標記為已開封" onPress={() => {
                      setDetailId(null);
                      openProductForm(detail, true);
                    }} />
                  )}
                  <CandyButton
                    small
                    tone="yellow"
                    label="心得"
                    onPress={() => {
                      setReviewTarget(detail);
                      setLocalReview({ rating: detail.rating || 5, text: detail.review || '' });
                    }}
                  />
                  {detail.status === 'using' && <CandyButton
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
                  />}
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