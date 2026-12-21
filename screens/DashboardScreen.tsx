import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Dimensions,
  Image,
  Keyboard,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  APP_THEMES,
  AppTheme,
  COMMUNITY_API_URL,
  getDaysLeft,
  CommunityPost,
  PERSONA_OPTIONS,
  Product,
  REVIEW_TAGS,
  Tab,
  ThemeMode,
} from '../theme';
import { SheetModal } from '../components/HeiseiUI';
import EggBadgeButton from '../components/EggBadgeButton';
import { DailyOmikuji } from '../components/DailyOmikuji';

type AppProduct = Product & { useCount?: number };

const { width: SCREEN_W } = Dimensions.get('window');

const stripPersonaSuffix = (p?: string) => (p || '混肌').replace(/代表/g, '');

const blankReview = (productId = '') => ({
  productId,
  anonName: '',
  persona: '混肌',
  rating: 5,
  tags: [] as string[],
  text: '',
});

const formatPostTime = (iso: string) => {
  const d = new Date(iso);
  return !iso || Number.isNaN(d.getTime())
    ? '剛剛'
    : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

type Props = {
  subHome: 'community' | 'recommend';
  using: AppProduct[];
  products: AppProduct[];
  categories: string[];
  posts: CommunityPost[];
  setPosts: React.Dispatch<React.SetStateAction<CommunityPost[]>>;
  likedPostIds: string[];
  setLikedPostIds: React.Dispatch<React.SetStateAction<string[]>>;
  myPostIds: string[];
  setMyPostIds: React.Dispatch<React.SetStateAction<string[]>>;
  commLoading: boolean;
  onFetchPosts: () => void;
  onNavigateTab: (nextTab: Tab, subProd?: 'all' | 'using' | 'finished' | 'expiring') => void;
  onOpenProductDetail: (id: string) => void;
  onGoAdd: () => void;
  onPet: () => void;
  showToast: (msg: string) => void;
  themeMode?: ThemeMode;
  T?: AppTheme;
};

export const DashboardScreen: React.FC<Props> = ({
  subHome,
  using,
  products,
  categories,
  posts,
  setPosts,
  likedPostIds,
  setLikedPostIds,
  myPostIds,
  setMyPostIds,
  commLoading,
  onFetchPosts,
  onNavigateTab,
  onOpenProductDetail,
  onGoAdd,
  onPet,
  showToast,
  T = APP_THEMES.warm,
}) => {
  // ===== 可自由拖曳的「蛋」浮標（預設右下角） =====
  const eggPos = useRef(new Animated.ValueXY({ x: SCREEN_W - 84, y: 420 })).current;
  const eggPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 5 || Math.abs(g.dy) > 5,
      onPanResponderGrant: () => {
        eggPos.extractOffset();
      },
      onPanResponderMove: Animated.event([null, { dx: eggPos.x, dy: eggPos.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: () => {
        eggPos.flattenOffset();
      },
    })
  ).current;
// ===== 蛋的抽籤功能狀態 =====
  const [showEggDraw, setShowEggDraw] = useState(false);
  const [drawnProduct, setDrawnProduct] = useState<AppProduct | null>(null);

  const handleEggDraw = () => {
    if (!using.length) {
      showToast('化妝櫃目前沒有使用中的商品可以抽籤喔');
      return;
    }
    const randomIdx = Math.floor(Math.random() * using.length);
    setDrawnProduct(using[randomIdx]);
    setShowEggDraw(true);
  };
  // ===== 蛋浮標開關（顯示原本的 DailyOmikuji 靈籤） =====
  const [showOmikuji, setShowOmikuji] = useState(false);
  // ===== 社群牆狀態 =====
  const [commSearch, setCommSearch] = useState('');
  const [commSearchFocused, setCommSearchFocused] = useState(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
  }, []);

  const handleSearchFocus = () => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    blurTimerRef.current = null;
    setCommSearchFocused(true);
  };
  const handleSearchBlur = () => {
    blurTimerRef.current = setTimeout(() => setCommSearchFocused(false), 150);
  };

  const trendingKeywords = useMemo(() => {
    const counts: Record<string, number> = {};
    const add = (value?: string) => {
      const word = String(value || '').trim();
      if (word) counts[word] = (counts[word] || 0) + 1;
    };
    posts.forEach((post) => {
      add(post.brand);
      post.tags?.forEach(add);
    });
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([word]) => word);
    return top.length ? top : ['口紅', '持妝', '不卡粉', '防曬', '保濕', '霧面'];
  }, [posts]);
  const [commCat, setCommCat] = useState('全部');
  const [commPersona, setCommPersona] = useState('全部');
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [commSubmitting, setCommSubmitting] = useState(false);
  const [showCommModal, setShowCommModal] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [commForm, setCommForm] = useState(blankReview());

  const personaFilterOptions = useMemo(() => {
    const cleaned = PERSONA_OPTIONS.map((p) => stripPersonaSuffix(p));
    return ['全部', ...Array.from(new Set(cleaned))];
  }, []);

  const hasActiveFilter = commCat !== '全部' || commPersona !== '全部';

  const postSheet = (body: object) =>
    fetch(COMMUNITY_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });

  const visiblePosts = posts.filter((p) => {
    const q = commSearch.trim().toLowerCase();
    const cleanedPersona = stripPersonaSuffix(p.persona);
    return (
      (commCat === '全部' || p.category === commCat) &&
      (commPersona === '全部' || cleanedPersona === commPersona) &&
      (!q ||
        `${p.brand} ${p.name} ${p.category} ${p.anonName} ${cleanedPersona} ${p.tags.join(' ')} ${p.text}`
          .toLowerCase()
          .includes(q))
    );
  });

  // ===== 推薦頁資料：常用單品 + 冷宮喚醒 =====
  const frequentProducts = useMemo(() => {
    return [...using].sort((a, b) => (b.useCount || 0) - (a.useCount || 0)).slice(0, 6);
  }, [using]);

  const neglectedProducts = useMemo(() => {
    return [...using]
      .sort((a, b) => {
        const diff = (a.useCount || 0) - (b.useCount || 0);
        if (diff !== 0) return diff;
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return ta - tb;
      })
      .slice(0, 4);
  }, [using]);

  // 雙欄推薦：沿用原有商品資料，不影響常用單品與冷宮喚醒區塊。
  const recommendFeed = useMemo(() => {
    const seen = new Set<string>();
    const items: { product: AppProduct; reason: string; urgent: boolean; ratio: number }[] = [];
    const add = (product: AppProduct, reason: string, urgent = false) => {
      if (seen.has(product.id)) return;
      seen.add(product.id);
      const ratio = items.length % 4 === 0 || items.length % 4 === 3 ? 4 / 5 : 1;
      items.push({ product, reason, urgent, ratio });
    };
    using.forEach((p) => {
      if (!p.expiry) return;
      const days = getDaysLeft(p.expiry);
      if (days <= 30) add(p, days <= 0 ? '已過期，請留意' : `剩 ${days} 天到期`, true);
    });
    using.filter((p) => typeof p.rating === 'number' && p.rating >= 4)
      .sort((a, b) => (b.rating || 0) - (a.rating || 0))
      .forEach((p) => add(p, `高分愛用 ★ ${(p.rating || 0).toFixed(1)}`));
    using.filter((p) => p.liked).forEach((p) => add(p, '你最喜歡'));
    neglectedProducts.forEach((p) => add(p, p.useCount ? `僅用 ${p.useCount} 次` : '很久沒拿'));
    using.forEach((p) => add(p, p.category));
    return [items.filter((_, i) => i % 2 === 0), items.filter((_, i) => i % 2 === 1)];
  }, [using, neglectedProducts]);

  const openCommunityForm = () => {
    if (!products.length) {
      return Alert.alert('化妝櫃還是空的喔', '請先新增至少一件商品，才能選擇商品發表實測評論！', [
        { text: '取消', style: 'cancel' },
        { text: '前往新增', onPress: onGoAdd },
      ]);
    }
    setEditingPost(null);
    setCommForm(blankReview(products[0].id));
    setShowCommModal(true);
  };

  const openEditCommunityPost = (post: CommunityPost) => {
    setEditingPost(post);
    setCommForm({
      productId: '',
      anonName: post.anonName === '匿名美妝控' ? '' : String(post.anonName || ''),
      persona: stripPersonaSuffix(post.persona),
      rating: post.rating || 5,
      tags: Array.isArray(post.tags) ? post.tags : [],
      text: post.text || '',
    });
    setShowCommModal(true);
  };

  const handlePublishReview = async () => {
    if (!commForm.text.trim()) return Alert.alert('請填寫總評論心得');

    if (editingPost) {
      setCommSubmitting(true);
      const updatedFields = {
        anonName: commForm.anonName.trim() || '匿名美妝控',
        persona: stripPersonaSuffix(commForm.persona),
        rating: commForm.rating,
        tags: commForm.tags,
        text: commForm.text.trim(),
      };
      try {
        const json = await (
          await postSheet({ action: 'edit', id: editingPost.id, ...updatedFields })
        ).json();
        if (json.success) {
          setPosts((prev) =>
            prev.map((p) => (p.id === editingPost.id ? { ...p, ...updatedFields } : p))
          );
          setEditingPost(null);
          setShowCommModal(false);
          showToast('已更新實測評論');
        } else {
          Alert.alert('更新失敗', '請確認 Google Apps Script 已支援 edit 功能');
        }
      } catch {
        Alert.alert('網路錯誤', '無法連線至 Google 試算表，請檢查網路狀態');
      } finally {
        setCommSubmitting(false);
      }
      return;
    }

    const targetProd = products.find((p) => p.id === commForm.productId);
    if (!targetProd) return Alert.alert('請選擇要評論的商品');

    setCommSubmitting(true);
    const payload = {
      id: Date.now().toString(),
      anonName: commForm.anonName.trim() || '匿名美妝控',
      persona: stripPersonaSuffix(commForm.persona),
      brand: targetProd.brand,
      name: targetProd.name,
      category: targetProd.category,
      rating: commForm.rating,
      tags: commForm.tags,
      text: commForm.text.trim(),
    };

    try {
      const json = await (await postSheet(payload)).json();
      if (json.success) {
        setPosts((prev) => [{ ...payload, timestamp: new Date().toISOString(), likes: 0 }, ...prev]);
        setMyPostIds((prev) => (prev.includes(payload.id) ? prev : [...prev, payload.id]));
        setShowCommModal(false);
        showToast('已發佈至雲端社群牆');
      } else {
        Alert.alert('發佈失敗', 'Google 試算表寫入異常，請稍後再試');
      }
    } catch {
      Alert.alert('網路錯誤', '無法連線至 Google 試算表，請檢查網路狀態');
    } finally {
      setCommSubmitting(false);
    }
  };

  const handleDeleteCommunityPost = (post: CommunityPost) => {
    Alert.alert('刪除評論', `確定要刪除「${post.brand} ${post.name}」的這篇實測評論嗎？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          try {
            const json = await (await postSheet({ action: 'delete', id: post.id })).json();
            if (json.success) {
              setPosts((prev) => prev.filter((p) => p.id !== post.id));
              setMyPostIds((prev) => prev.filter((id) => id !== post.id));
              showToast('已刪除評論');
            } else {
              Alert.alert('刪除失敗', '請確認 Google Apps Script 已支援 delete 功能');
            }
          } catch {
            Alert.alert('網路錯誤', '無法連線至 Google 試算表，請檢查網路狀態');
          }
        },
      },
    ]);
  };

  const handleLikePost = (post: CommunityPost) => {
    const liked = likedPostIds.includes(post.id);
    const delta = liked ? -1 : 1;
    setLikedPostIds((prev) =>
      liked ? prev.filter((id) => id !== post.id) : [...prev, post.id]
    );
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, likes: Math.max(0, p.likes + delta) } : p))
    );
    postSheet({ action: 'like', id: post.id, delta }).catch(() => {});
  };

  return (
    <View style={[s.pageWrap, { backgroundColor: T.bg }]}>
      {subHome === 'community' ? (
        /* ================= 首頁預設：社群動態牆（Threads 風） ================= */
        <>
          <View style={s.searchArea}>
            <View style={[s.searchBox, { backgroundColor: T.inputBg }]}>
              <Ionicons name="search" size={16} color={T.sub} style={{ marginRight: 8 }} />
              <TextInput
                value={commSearch}
                onChangeText={setCommSearch}
                placeholder="搜尋品牌、品名或標籤..."
                onFocus={handleSearchFocus}
                onBlur={handleSearchBlur}
                returnKeyType="search"
                placeholderTextColor={T.sub}
                style={[s.searchInput, { color: T.text }]}
              />
              {!!commSearch && (
                <Pressable onPress={() => setCommSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={T.sub} />
                </Pressable>
              )}
            </View>
            <Pressable onPress={() => setShowFilterModal(true)} style={s.iconBtn} hitSlop={6}>
              <Ionicons
                name="options-outline"
                size={22}
                color={hasActiveFilter ? T.text : T.sub}
              />
              {hasActiveFilter && <View style={[s.filterDot, { backgroundColor: T.heart }]} />}
            </Pressable>
          </View>

          {commSearchFocused && !commSearch.trim() && (
            <View style={[s.hotSearchWrap, { borderBottomColor: T.border }]}>
              <Text style={[s.hotTitle, { color: T.sub }]}>熱門搜尋</Text>
              <View style={s.hotRow}>
                {trendingKeywords.map((keyword) => (
                  <Pressable key={keyword} onPress={() => {
                    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
                    blurTimerRef.current = null;
                    setCommSearch(keyword);
                    setCommSearchFocused(false);
                    Keyboard.dismiss();
                  }}>
                    <Text style={[s.hotWord, { color: T.link }]}>#{keyword}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          <View style={[s.toolbar, { borderBottomColor: T.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[s.countTxt, { color: T.text }]}>{visiblePosts.length} 則貼文</Text>
              {hasActiveFilter && (
                <Pressable
                  onPress={() => {
                    setCommCat('全部');
                    setCommPersona('全部');
                  }}
                  hitSlop={8}
                >
                  <Text style={[s.linkTxt, { color: T.blue }]}>清除篩選</Text>
                </Pressable>
              )}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Pressable onPress={onFetchPosts} hitSlop={8}>
                {commLoading ? (
                  <ActivityIndicator size="small" color={T.text} />
                ) : (
                  <Ionicons name="refresh-outline" size={20} color={T.text} />
                )}
              </Pressable>
              <Pressable
                onPress={openCommunityForm}
                style={[s.publishBtn, { backgroundColor: T.btnBg }]}
                hitSlop={6}
              >
                <Text style={[s.publishTxt, { color: T.btnText }]}>發表</Text>
              </Pressable>
            </View>
          </View>

          {commLoading && !posts.length ? (
            <View style={s.emptyWrap}>
              <ActivityIndicator color={T.text} />
              <Text style={[s.subTxt, { marginTop: 10, color: T.sub }]}>載入最新貼文中...</Text>
            </View>
          ) : visiblePosts.length ? (
            visiblePosts.map((c) => {
              const isLiked = likedPostIds.includes(c.id);
              const isMine = myPostIds.includes(c.id);
              const avatarChar = String(c.anonName || '').trim().slice(0, 1) || '匿';
              return (
                <View key={c.id} style={[s.post, { backgroundColor: T.bg, borderBottomColor: T.border }]}>
                  <View style={s.postHeader}>
                    <View style={[s.avatar, { backgroundColor: T.surface, borderColor: T.border }]}>
                      <Text style={[s.avatarTxt, { color: T.text }]}>{avatarChar}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.authorLine, { color: T.text }]} numberOfLines={1}>
                        <Text style={{ fontWeight: '600' }}>{c.anonName || '匿名美妝控'}</Text>
                        <Text style={{ color: T.sub }}> · {stripPersonaSuffix(c.persona)}</Text>
                      </Text>
                      <Text style={[s.timeTxt, { color: T.sub }]}>{formatPostTime(c.timestamp)}</Text>
                    </View>
                    {isMine && (
                      <Pressable
                        onPress={() =>
                          Alert.alert('管理這篇貼文', '請選擇要執行的操作', [
                            { text: '編輯貼文', onPress: () => openEditCommunityPost(c) },
                            { text: '刪除貼文', style: 'destructive', onPress: () => handleDeleteCommunityPost(c) },
                            { text: '取消', style: 'cancel' },
                          ])
                        }
                        hitSlop={10}
                      >
                        <Ionicons name="ellipsis-horizontal" size={20} color={T.text} />
                      </Pressable>
                    )}
                  </View>

                  <View style={s.postContent}>
                    <View style={s.ratingRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons
                          key={n}
                          name={n <= c.rating ? 'star' : 'star-outline'}
                          size={14}
                          color={n <= c.rating ? T.text : T.starOff}
                        />
                      ))}
                    </View>
                    <Text style={[s.bodyTxt, { color: T.text }]}>{c.text}</Text>
                    {!!c.tags?.length && (
                      <Text style={[s.hashtagLine, { color: T.link }]}>
                        {c.tags.map((t) => `#${t}`).join('  ')}
                      </Text>
                    )}
                    <View style={[s.prodRow, { backgroundColor: T.surface, borderColor: T.border }]}>
                      <Text style={[s.prodTxt, { color: T.text }]} numberOfLines={1}>
                        <Text style={{ fontWeight: '600', color: T.sub }}>{c.category}</Text>
                        {'  '}
                        {c.brand} · {c.name}
                      </Text>
                    </View>
                  </View>

                  <View style={s.actionRow}>
                    <Pressable onPress={() => handleLikePost(c)} style={s.actionBtn} hitSlop={8}>
                      <Ionicons
                        name={isLiked ? 'heart' : 'heart-outline'}
                        size={22}
                        color={isLiked ? T.heart : T.text}
                      />
                      {c.likes > 0 && (
                        <Text style={[s.likeCount, { color: isLiked ? T.heart : T.text }]}>
                          {c.likes}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </View>
              );
            })
          ) : (
            <View style={s.emptyWrap}>
              <Text style={[s.emptyTxt, { color: T.sub }]}>
                還沒有符合條件的貼文{'\n'}點擊右上角「發表」分享第一篇心得
              </Text>
            </View>
          )}
        </>
      ) : (
        /* ================= 推薦分頁：常用單品 ＋ 冷宮喚醒 ================= */
        <>
          <View style={[s.section, { borderBottomColor: T.border }]}>
            <View style={s.secRow}>
              <Text style={[s.secTitle, { color: T.text }]}>常用單品</Text>
              <Pressable onPress={() => onNavigateTab('products', 'using')} hitSlop={8}>
                <Text style={[s.linkTxt, { color: T.blue }]}>查看全部</Text>
              </Pressable>
            </View>

            {frequentProducts.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingRight: 16 }}
              >
                {frequentProducts.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => onOpenProductDetail(p.id)}
                    style={({ pressed }) => [s.horizCard, pressed && { opacity: 0.8 }]}
                  >
                    <View style={[s.horizImg, { backgroundColor: T.surface, borderColor: T.border }]}>
                      {p.photo ? (
                        <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                      ) : (
                        <Text style={{ fontSize: 15, fontWeight: '700', color: T.sub }}>
                          {p.brand.slice(0, 2).toUpperCase() || 'HR'}
                        </Text>
                      )}
                      <View style={[s.zoneTag, { backgroundColor: T.btnBg }]}>
                        <Text style={[s.zoneTagTxt, { color: T.btnText }]}>{p.zone}</Text>
                      </View>
                    </View>
                    <Text style={[s.horizName, { color: T.text }]} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <Text style={[s.horizSub, { color: T.sub }]} numberOfLines={1}>
                      {p.useCount ? `已用 ${p.useCount} 次` : p.brand}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Pressable
                onPress={onGoAdd}
                style={[s.emptyCard, { backgroundColor: T.surface, borderColor: T.border }]}
              >
                <Ionicons name="add-circle-outline" size={22} color={T.sub} />
                <Text style={[s.emptyTxt, { color: T.sub }]}>尚無使用中商品，點此新增</Text>
              </Pressable>
            )}
          </View>

          {/* 同學版雙欄瀑布流：保留主版的常用單品與冷宮喚醒，不直接覆蓋 */}
          {using.length > 0 && (
            <View style={[s.section, { borderBottomColor: T.border }]}>
              <Text style={[s.secTitle, { color: T.text, marginBottom: 12 }]}>為你推薦・雙欄探索</Text>
              <View style={s.xhsColumns}>
                {recommendFeed.map((column, columnIndex) => (
                  <View key={columnIndex} style={s.xhsCol}>
                    {column.map(({ product: p, reason, urgent, ratio }) => (
                      <Pressable
                        key={p.id}
                        onPress={() => onOpenProductDetail(p.id)}
                        style={({ pressed }) => [
                          s.xhsCard,
                          { backgroundColor: T.surface, borderColor: T.border },
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <View style={[s.xhsImgBox, { aspectRatio: ratio, backgroundColor: T.inputBg }]}>
                          {p.photo ? (
                            <Image source={{ uri: p.photo }} style={s.xhsImg} />
                          ) : (
                            <Text style={[s.xhsFallbackTxt, { color: T.sub }]}>
                              {p.brand.slice(0, 2).toUpperCase() || 'HR'}
                            </Text>
                          )}
                        </View>
                        <View style={s.xhsMeta}>
                          <Text style={[s.xhsTitle, { color: T.text }]} numberOfLines={2}>{p.name}</Text>
                          <Text style={[s.xhsReason, { color: urgent ? T.heart : T.sub }]} numberOfLines={1}>
                            {reason}
                          </Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ))}
              </View>
            </View>
          )}

          <View style={s.sectionNoBorder}>
            <Text style={[s.secTitle, { color: T.text, marginBottom: 12 }]}>
              很久沒用・別忘了它們
            </Text>
            {neglectedProducts.length > 0 ? (
              <View style={[s.listCard, { backgroundColor: T.surface, borderColor: T.border }]}>
                {neglectedProducts.map((p, idx) => {
                  const isLast = idx === neglectedProducts.length - 1;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => onOpenProductDetail(p.id)}
                      style={({ pressed }) => [
                        s.listRow,
                        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: T.border },
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <View style={[s.rowThumb, { backgroundColor: T.inputBg }]}>
                        {p.photo ? (
                          <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                        ) : (
                          <Text style={{ fontSize: 12, fontWeight: '700', color: T.sub }}>
                            {p.brand.slice(0, 2).toUpperCase() || 'HR'}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.rowTitle, { color: T.text }]} numberOfLines={1}>
                          {p.brand} {p.name}
                        </Text>
                        <Text style={[s.rowSub, { color: T.sub }]}>
                          {p.zone} · {p.category}
                        </Text>
                      </View>
                      <Text style={[s.rowBadgeTxt, { color: T.sub }]}>
                        {p.useCount ? `僅用 ${p.useCount} 次` : '尚未紀錄'}
                      </Text>
                      <Ionicons name="chevron-forward" size={15} color={T.sub} />
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={[s.emptyCard, { backgroundColor: T.surface, borderColor: T.border }]}>
                <Text style={[s.emptyTxt, { color: T.sub }]}>所有單品都有被好好寵幸</Text>
              </View>
            )}
          </View>
        </>
      )}

      {/* 右下角：可自由拖曳的「蛋」浮標（僅在首頁出現） */}
      <Animated.View
        {...eggPan.panHandlers}
        style={[
          s.floatingEgg,
          { transform: [{ translateX: eggPos.x }, { translateY: eggPos.y }] },
        ]}
      >
        <Pressable
          onPress={() => setShowOmikuji(true)}
          style={({ pressed }) => [pressed && { transform: [{ scale: 0.92 }] }]}
        >
          <EggBadgeButton size={58} isOpen={showOmikuji} accentColor="#FFFDF8" />
        </Pressable>
      </Animated.View>
      {/* 篩選彈窗 */}
      <SheetModal visible={showFilterModal} onClose={() => setShowFilterModal(false)} title="篩選貼文">
        <View style={{ marginTop: 6 }}>
          <Text style={s.secLabel}>商品分類</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {['全部', ...categories].map((cat) => {
              const active = commCat === cat;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCommCat(cat)}
                  style={[s.filterChip, active && { backgroundColor: '#262626' }]}
                >
                  <Text style={[s.pillTxt, active && { color: '#FFFFFF', fontWeight: '600' }]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.secLabel}>使用者膚質</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {personaFilterOptions.map((persona) => {
              const active = commPersona === persona;
              return (
                <Pressable
                  key={persona}
                  onPress={() => setCommPersona(persona)}
                  style={[s.filterChip, active && { backgroundColor: '#262626' }]}
                >
                  <Text style={[s.pillTxt, active && { color: '#FFFFFF', fontWeight: '600' }]}>
                    {persona}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 22, marginBottom: 6 }}>
            <Pressable
              onPress={() => {
                setCommCat('全部');
                setCommPersona('全部');
              }}
              style={s.btnCancel}
            >
              <Text style={s.modalBtnTxt}>重設</Text>
            </Pressable>
            <Pressable onPress={() => setShowFilterModal(false)} style={s.btnConfirm}>
              <Text style={[s.modalBtnTxt, { color: '#FFFFFF' }]}>
                套用（{visiblePosts.length} 則）
              </Text>
            </Pressable>
          </View>
        </View>
      </SheetModal>

      {/* 發表 / 編輯貼文彈窗 */}
      <SheetModal
        visible={showCommModal}
        onClose={() => {
          setEditingPost(null);
          setShowCommModal(false);
        }}
        title={editingPost ? '編輯貼文' : '發表實測貼文'}
        maxHeight="88%"
      >
        <ScrollView showsVerticalScrollIndicator={false} style={{ marginTop: 8 }}>
          <Text style={s.secLabel}>
            1. {editingPost ? '評論的單品（固定不可更改）' : '選擇要評論的化妝櫃單品'}
          </Text>
          {editingPost ? (
            <View style={[s.prodRow, { backgroundColor: '#FAFAFA', borderColor: '#EFEFEF' }]}>
              <Text style={[s.prodTxt, { color: '#262626' }]} numberOfLines={1}>
                <Text style={{ fontWeight: '600', color: '#8E8E8E' }}>{editingPost.category}</Text>
                {'  '}
                {editingPost.brand} · {editingPost.name}
              </Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
              {products.map((p) => {
                const isSel = commForm.productId === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setCommForm((f) => ({ ...f, productId: p.id }))}
                    style={[s.selectProdChip, isSel && { backgroundColor: '#262626' }]}
                  >
                    <Text style={{ fontSize: 12, color: isSel ? '#FFFFFF' : '#8E8E8E' }}>{p.category}</Text>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: isSel ? '#FFFFFF' : '#262626' }} numberOfLines={1}>
                      {p.brand} {p.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}
          <Text style={s.secLabel}>2. 設定匿名身分</Text>
          <TextInput
            value={commForm.anonName}
            onChangeText={(v) => setCommForm((f) => ({ ...f, anonName: v }))}
            placeholder="自訂匿名暱稱（留空則顯示「匿名美妝控」）"
            placeholderTextColor="#8E8E8E"
            style={[s.input, { marginBottom: 8 }]}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {PERSONA_OPTIONS.map((p) => {
              const label = stripPersonaSuffix(p);
              const active = commForm.persona === label;
              return (
                <Pressable
                  key={label}
                  onPress={() => setCommForm((f) => ({ ...f, persona: label }))}
                  style={[s.filterChip, active && { backgroundColor: '#262626' }]}
                >
                  <Text style={[s.pillTxt, active && { color: '#FFFFFF' }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.secLabel}>3. 整體推薦星級（{commForm.rating} / 5 星）</Text>
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} onPress={() => setCommForm((f) => ({ ...f, rating: n }))} style={{ padding: 4 }}>
                <Ionicons
                  name={n <= commForm.rating ? 'star' : 'star-outline'}
                  size={28}
                  color={n <= commForm.rating ? '#262626' : '#DBDBDB'}
                />
              </Pressable>
            ))}
          </View>
          <Text style={s.secLabel}>4. 選擇實測感受標籤（可多選）</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {REVIEW_TAGS.map((tag) => {
              const active = commForm.tags.includes(tag);
              return (
                <Pressable
                  key={tag}
                  onPress={() =>
                    setCommForm((f) => ({
                      ...f,
                      tags: active ? f.tags.filter((t) => t !== tag) : [...f.tags, tag],
                    }))
                  }
                  style={[s.filterChip, active && { backgroundColor: '#262626' }]}
                >
                  <Text style={[s.pillTxt, active && { color: '#FFFFFF' }]}>#{tag}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={s.secLabel}>5. 撰寫總評論心得</Text>
          <TextInput
            value={commForm.text}
            onChangeText={(v) => setCommForm((f) => ({ ...f, text: v }))}
            placeholder="分享質地、持妝度、顯色度或是否會回購..."
            placeholderTextColor="#8E8E8E"
            multiline
            numberOfLines={4}
            textAlignVertical="top"
            style={[s.input, { minHeight: 92 }]}
          />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, marginBottom: 10 }}>
            <Pressable
              onPress={() => {
                setEditingPost(null);
                setShowCommModal(false);
              }}
              style={s.btnCancel}
            >
              <Text style={s.modalBtnTxt}>取消</Text>
            </Pressable>
            <Pressable
              onPress={handlePublishReview}
              disabled={commSubmitting}
              style={[s.btnConfirm, commSubmitting && { opacity: 0.6 }]}
            >
              <Text style={[s.modalBtnTxt, { color: '#FFFFFF' }]}>
                {commSubmitting ? (editingPost ? '儲存中...' : '發佈中...') : editingPost ? '儲存修改' : '發佈貼文'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SheetModal>
     {/* 蛋的靈籤彈窗（直接呼叫原本的 DailyOmikuji） */}
      <SheetModal
        visible={showOmikuji}
        onClose={() => setShowOmikuji(false)}
        title="今日靈籤"
      >
        <View style={{ paddingVertical: 8 }}>
          <DailyOmikuji
            cosmetics={using}
            onOpenProduct={(p) => {
              setShowOmikuji(false);
              onOpenProductDetail(p.id);
            }}
            onGoAdd={() => {
              setShowOmikuji(false);
              onGoAdd();
            }}
          />
        </View>
      </SheetModal>
    </View>
  );
};

const s = StyleSheet.create({
  pageWrap: { marginHorizontal: -16, minHeight: 620 },
  floatingEgg: { position: 'absolute', top: 0, left: 0, zIndex: 99 },
  hotSearchWrap: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  hotTitle: { fontSize: 12, marginBottom: 8, fontWeight: '600' },
  hotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  hotWord: { fontSize: 13, fontWeight: '600' },
  searchArea: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 10, paddingHorizontal: 12, height: 38 },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  iconBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  filterDot: { position: 'absolute', top: 7, right: 4, width: 7, height: 7, borderRadius: 3.5 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  countTxt: { fontSize: 13, fontWeight: '600' },
  linkTxt: { fontSize: 13, fontWeight: '600' },
  publishBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  publishTxt: { fontSize: 13, fontWeight: '600' },
  post: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  postHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  avatar: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { fontSize: 14, fontWeight: '600' },
  authorLine: { fontSize: 14 },
  timeTxt: { fontSize: 11, marginTop: 1 },
  postContent: { paddingHorizontal: 16, marginTop: 10 },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 8 },
  bodyTxt: { fontSize: 15, lineHeight: 22 },
  hashtagLine: { marginTop: 8, fontSize: 14 },
  prodRow: { marginTop: 10, paddingVertical: 8, paddingHorizontal: 12, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth },
  prodTxt: { fontSize: 13 },
  actionRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginTop: 10 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, padding: 2 },
  likeCount: { fontSize: 14, fontWeight: '600' },
  emptyWrap: { paddingVertical: 60, paddingHorizontal: 24, alignItems: 'center' },
  emptyTxt: { fontSize: 14, textAlign: 'center', lineHeight: 22 },
  subTxt: { fontSize: 13 },
  section: { paddingHorizontal: 16, paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  sectionNoBorder: { paddingHorizontal: 16, paddingVertical: 16 },
  secRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  secTitle: { fontSize: 16, fontWeight: '600' },
  horizCard: { width: 96 },
  horizImg: { width: 96, height: 96, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  zoneTag: { position: 'absolute', bottom: 6, left: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  zoneTagTxt: { fontSize: 10, fontWeight: '700' },
  horizName: { fontSize: 13, fontWeight: '600' },
  horizSub: { fontSize: 11, marginTop: 1 },
  listCard: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10 },
  rowThumb: { width: 42, height: 42, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 14, fontWeight: '600' },
  rowSub: { fontSize: 12, marginTop: 2 },
  rowBadgeTxt: { fontSize: 12, fontWeight: '600', marginRight: 2 },
  xhsColumns: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  xhsCol: { flex: 1, gap: 10 },
  xhsCard: { borderRadius: 12, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  xhsImgBox: { width: '100%', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  xhsImg: { width: '100%', height: '100%' },
  xhsFallbackTxt: { fontSize: 18, fontWeight: '700', letterSpacing: 1 },
  xhsMeta: { paddingHorizontal: 10, paddingVertical: 9 },
  xhsTitle: { fontSize: 14, fontWeight: '600', lineHeight: 19 },
  xhsReason: { fontSize: 12, fontWeight: '500', marginTop: 4 },
  emptyCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  secLabel: { fontSize: 14, fontWeight: '600', color: '#262626', marginTop: 14, marginBottom: 8 },
  filterChip: { backgroundColor: '#F2F2F2', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  pillTxt: { fontSize: 12, color: '#262626', fontWeight: '500' },
  selectProdChip: { backgroundColor: '#F5F5F5', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 14, marginRight: 8, maxWidth: 185 },
  input: { backgroundColor: '#F5F5F5', borderRadius: 10, padding: 12, color: '#262626', fontSize: 14 },
  btnCancel: { flex: 1, paddingVertical: 13, borderRadius: 10, backgroundColor: '#EFEFEF', alignItems: 'center' },
  btnConfirm: { flex: 1, paddingVertical: 13, borderRadius: 10, backgroundColor: '#262626', alignItems: 'center' },
  modalBtnTxt: { fontSize: 15, fontWeight: '600', color: '#262626' },
});