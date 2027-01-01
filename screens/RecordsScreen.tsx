import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  Keyboard,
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
  CommunityPost,
  Product,
  ThemeMode,
} from '../theme';
import { CommunityFilterSheet } from '../components/CommunityFilterSheet';
import { CommunityProductSummary, CommunityReviewSheet } from '../components/CommunityReviewSheet';
import { emptyCommunityFilters, filterCommunityPosts, hasCommunityFilters, normalizePersona } from '../src/communityFilters';
import { normalizePrice } from '../src/pricing';
import { communityLevelSuffix } from '../src/communityMetadata';
import { createCommunityPost } from '../src/communityPublish';
import { hasCommunityPostId, sameCommunityPostId, withoutCommunityPostId } from '../src/communityPostIdentity';

type AppProduct = Product & { useCount?: number };

const SCREEN_WIDTH = Dimensions.get('window').width;
const GRID_GAP = 2;
const GRID_SIZE = (SCREEN_WIDTH - GRID_GAP * 2) / 3;

const stripPersonaSuffix = normalizePersona;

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
  subRec: 'mine' | 'community';
  products: AppProduct[];
  categories: string[];
  avg: string;
  posts: CommunityPost[];
  setPosts: React.Dispatch<React.SetStateAction<CommunityPost[]>>;
  likedPostIds: string[];
  setLikedPostIds: React.Dispatch<React.SetStateAction<string[]>>;
  myPostIds: string[];
  setMyPostIds: React.Dispatch<React.SetStateAction<string[]>>;
  commLoading: boolean;
  currentLevel: number;
  onFetchPosts: () => void;
  onOpenProductDetail: (id: string) => void;
  onOpenReviewModal: (product: AppProduct) => void;
  onGoAddProduct: () => void;
  showToast: (msg: string) => void;
  themeMode?: ThemeMode;
  T?: AppTheme;
};

export const RecordsScreen: React.FC<Props> = ({
  subRec,
  products,
  categories,
  avg,
  posts,
  setPosts,
  likedPostIds,
  setLikedPostIds,
  myPostIds,
  setMyPostIds,
  commLoading,
  currentLevel,
  onFetchPosts,
  onOpenProductDetail,
  onOpenReviewModal,
  onGoAddProduct,
  showToast,
  T = APP_THEMES.warm,
}) => {
  const [myReviewSearch, setMyReviewSearch] = useState('');
  const [showPendingReviews, setShowPendingReviews] = useState(false);
  const [commSearch, setCommSearch] = useState('');
  const [commSearchFocused, setCommSearchFocused] = useState(false);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [filters, setFilters] = useState(emptyCommunityFilters);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [commSubmitting, setCommSubmitting] = useState(false);
  const [showCommModal, setShowCommModal] = useState(false);
  const [editingPost, setEditingPost] = useState<CommunityPost | null>(null);
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const selectedPost = posts.find(post => sameCommunityPostId(post.id, selectedPostId)) ?? null;

  const openPostDetail = (post: CommunityPost) => {
    Keyboard.dismiss();
    setCommSearchFocused(false);
    setSelectedPostId(String(post.id));
  };
  const [commForm, setCommForm] = useState(blankReview());

  useEffect(() => {
    return () => {
      if (blurTimerRef.current) {
        clearTimeout(blurTimerRef.current);
        blurTimerRef.current = null;
      }
    };
  }, []);

  const handleSearchFocus = () => {
    if (blurTimerRef.current) {
      clearTimeout(blurTimerRef.current);
      blurTimerRef.current = null;
    }
    setCommSearchFocused(true);
  };

  const handleSearchBlur = () => {
    blurTimerRef.current = setTimeout(() => {
      setCommSearchFocused(false);
    }, 150);
  };

  const hasActiveFilter = hasCommunityFilters(filters);

  const postSheet = (body: object) =>
    fetch(COMMUNITY_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    });

  // 我的評價分頁資料
  const myReviewQuery = myReviewSearch.trim().toLowerCase();
  const reviewedItems = useMemo(
    () =>
      products.filter(
        (p) =>
          ((typeof p.rating === 'number' && p.rating > 0) || !!String(p.review || '').trim()) &&
          (!myReviewQuery || `${p.brand} ${p.name} ${p.review || ''}`.toLowerCase().includes(myReviewQuery))
      ),
    [products, myReviewQuery]
  );

  const unreviewedFinished = useMemo(
    () =>
      products.filter(
        (p) =>
          p.status === 'finished' &&
          !p.rating &&
          !String(p.review || '').trim() &&
          (!myReviewQuery || `${p.brand} ${p.name}`.toLowerCase().includes(myReviewQuery))
      ),
    [products, myReviewQuery]
  );

  const visiblePosts = useMemo(
    () => filterCommunityPosts(posts, filters, commSearch),
    [posts, filters, commSearch]
  );

  const trendingKeywords = useMemo(() => {
    const counts: Record<string, number> = {};
    const addCount = (word?: string) => {
      const w = String(word || '').trim();
      if (!w) return;
      counts[w] = (counts[w] || 0) + 1;
    };

    posts.forEach((p) => {
      addCount(p.brand);
      p.tags?.forEach((t) => addCount(t));
    });

    const sorted = Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([word]) => word);

    return sorted.length > 0 ? sorted : ['口紅', '持妝', '不卡粉', '防曬', '保濕', '霧面'];
  }, [posts]);

  const openCommunityForm = () => {
    if (!products.length) {
      return Alert.alert('化妝櫃還是空的喔', '請先新增至少一件商品，才能選擇商品發表實測評論！', [
        { text: '取消', style: 'cancel' },
        { text: '前往新增', onPress: onGoAddProduct },
      ]);
    }
    setSelectedPostId(null);
    setEditingPost(null);
    setCommForm(blankReview(products[0].id));
    setShowCommModal(true);
  };

  const openEditCommunityPost = (post: CommunityPost) => {
    if (!hasCommunityPostId(myPostIds, post.id)) return;
    setSelectedPostId(null);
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
            prev.map((p) => (sameCommunityPostId(p.id, editingPost.id) ? { ...p, ...updatedFields } : p))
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
      price: normalizePrice(targetProd.price),
      level: currentLevel,
      rating: commForm.rating,
      tags: commForm.tags,
      text: commForm.text.trim(),
    };

    try {
      const saved = await createCommunityPost(COMMUNITY_API_URL, payload);
      setPosts((prev) => [saved, ...prev.filter(post => !sameCommunityPostId(post.id, saved.id))]);
      setMyPostIds((prev) => (hasCommunityPostId(prev, saved.id) ? prev : [...prev, saved.id]));
      setShowCommModal(false);
      showToast('已發佈至雲端社群牆');
    } catch (error) {
      Alert.alert('發佈提示', error instanceof Error ? error.message : '無法連線至 Google 試算表，請檢查網路狀態');
    } finally {
      setCommSubmitting(false);
    }
  };

  const handleDeleteCommunityPost = (post: CommunityPost) => {
    if (!hasCommunityPostId(myPostIds, post.id)) return;
    Alert.alert('刪除評論', `確定要刪除「${post.brand} ${post.name}」的這篇實測評論嗎？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '刪除',
        style: 'destructive',
        onPress: async () => {
          try {
            const json = await (await postSheet({ action: 'delete', id: post.id })).json();
            if (json.success) {
              setPosts((prev) => prev.filter(p => !sameCommunityPostId(p.id, post.id)));
              setMyPostIds((prev) => withoutCommunityPostId(prev, post.id));
              setSelectedPostId(id => sameCommunityPostId(id, post.id) ? null : id);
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
    const liked = hasCommunityPostId(likedPostIds, post.id);
    const delta = liked ? -1 : 1;
    setLikedPostIds((prev) =>
      liked ? withoutCommunityPostId(prev, post.id) : [...prev, String(post.id)]
    );
    setPosts((prev) =>
      prev.map((p) => (sameCommunityPostId(p.id, post.id) ? { ...p, likes: Math.max(0, (Number(p.likes) || 0) + delta) } : p))
    );
    postSheet({ action: 'like', id: post.id, delta }).catch(() => {});
  };

  return (
    <>
      {subRec === 'mine' ? (
        /* ================= 我的評價：IG 3 格正方形縮圖牆 ================= */
        <View style={[s.igFeedWrap, { backgroundColor: T.bg }]}>
          <View style={[s.igSearchArea, { backgroundColor: T.bg }]}>
            <View style={[s.igSearchBox, { backgroundColor: T.inputBg }]}>
              <Ionicons name="search" size={16} color={T.sub} style={{ marginRight: 8 }} />
              <TextInput
                value={myReviewSearch}
                onChangeText={setMyReviewSearch}
                placeholder="搜尋商品名稱、品牌或心得..."
                placeholderTextColor={T.sub}
                style={[s.igSearchInput, { color: T.text }]}
              />
              {!!myReviewSearch && (
                <Pressable onPress={() => setMyReviewSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={T.sub} />
                </Pressable>
              )}
            </View>
          </View>

          <View style={[s.igStatsStrip, { borderBottomColor: T.border }]}>
            <Text style={[s.igCountTxt, { color: T.text }]}>
              {reviewedItems.length} 篇評價
            </Text>
            <Text style={[s.igSubTxt, { color: T.sub }]}>
              平均 {avg} ★ · 待補 {unreviewedFinished.length} 件
            </Text>
          </View>

          {reviewedItems.length ? (
            <View style={s.igGrid}>
              {reviewedItems.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => onOpenReviewModal(p)}
                  onLongPress={() => onOpenProductDetail(p.id)}
                  style={[s.igGridCell, { backgroundColor: T.surface }]}
                >
                  {p.photo ? (
                    <Image source={{ uri: p.photo }} style={s.igGridImg} />
                  ) : (
                    <View style={[s.igGridImg, s.igGridFallback]}>
                      <Text style={[s.igGridBrand, { color: T.text }]} numberOfLines={1}>
                        {p.brand || 'HR'}
                      </Text>
                      <Text style={[s.igGridName, { color: T.sub }]} numberOfLines={2}>
                        {p.name}
                      </Text>
                    </View>
                  )}
                  <View style={s.igGridBadge}>
                    <Ionicons name="star" size={10} color="#FFFFFF" />
                    <Text style={s.igGridBadgeTxt}>{p.rating || 0}</Text>
                  </View>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={s.igEmptyWrap}>
              <Text style={[s.igEmptyTxt, { color: T.sub }]}>
                {myReviewQuery
                  ? '找不到符合搜尋條件的心得'
                  : '還沒有寫下任何心得\n點擊商品即可新增評價'}
              </Text>
            </View>
          )}

          {unreviewedFinished.length > 0 && (
            <View style={{ paddingHorizontal: 16, marginTop: 20 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={showPendingReviews ? '收合待補心得商品' : '展開待補心得商品'}
                onPress={() => setShowPendingReviews((prev) => !prev)}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 }}
              >
                <Text style={[s.secLabel, { color: T.sub, marginTop: 0 }]}>待補心得的空瓶（{unreviewedFinished.length}）</Text>
                <Ionicons name={showPendingReviews ? 'chevron-up' : 'chevron-down'} size={18} color={T.sub} />
              </Pressable>
              {showPendingReviews && unreviewedFinished.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => onOpenReviewModal(p)}
                  style={[s.emptyDraftRow, { borderBottomColor: T.border }]}
                >
                  <Ionicons name="sparkles-outline" size={16} color={T.sub} />
                  <Text style={[s.igSubTxt, { flex: 1, color: T.text }]} numberOfLines={1}>
                    {p.brand} {p.name}
                  </Text>
                  <Text style={[s.igClearFilterTxt, { color: T.blue }]}>補心得</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
      ) : (
        /* ================= 社群牆：連動全域主題的 IG 動態牆 ================= */
        <View style={[s.igFeedWrap, { backgroundColor: T.bg }]}>
          <View style={[s.igSearchArea, { backgroundColor: T.bg }]}>
            <View style={[s.igSearchBox, { backgroundColor: T.inputBg }]}>
              <Ionicons name="search" size={16} color={T.sub} style={{ marginRight: 8 }} />
              <TextInput
                value={commSearch}
                onChangeText={setCommSearch}
                placeholder="搜尋品牌、品名或標籤..."
                placeholderTextColor={T.sub}
                onFocus={handleSearchFocus}
                onBlur={handleSearchBlur}
                style={[s.igSearchInput, { color: T.text }]}
                returnKeyType="search"
              />
              {!!commSearch && (
                <Pressable onPress={() => setCommSearch('')} hitSlop={8}>
                  <Ionicons name="close-circle" size={16} color={T.sub} />
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={() => {
                setCommSearchFocused(false);
                Keyboard.dismiss();
                setShowFilterModal(true);
              }}
              style={s.igIconBtn}
              hitSlop={6}
            >
              <Ionicons
                name="options-outline"
                size={22}
                color={hasActiveFilter ? T.text : T.sub}
              />
              {hasActiveFilter && <View style={[s.igFilterDot, { backgroundColor: T.heart }]} />}
            </Pressable>
          </View>

          {commSearchFocused && !commSearch.trim() && (
            <View style={[s.igHotSearchWrap, { borderBottomColor: T.border }]}>
              <Text style={[s.igHotTitle, { color: T.sub }]}>熱門搜尋</Text>
              <View style={s.igHotRow}>
                {trendingKeywords.map((kw) => (
                  <Pressable
                    key={kw}
                    onPress={() => {
                      if (blurTimerRef.current) {
                        clearTimeout(blurTimerRef.current);
                        blurTimerRef.current = null;
                      }
                      setCommSearch(kw);
                      setCommSearchFocused(false);
                      Keyboard.dismiss();
                    }}
                  >
                    <Text style={[s.igHotWord, { color: T.link }]}>#{kw}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}

          {/* 工具列：貼文數 / 重整 / 發表（已移除局部切換按鈕） */}
          <View style={[s.igToolbar, { borderBottomColor: T.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[s.igCountTxt, { color: T.text }]}>{visiblePosts.length} 則貼文</Text>
              {hasActiveFilter && (
                <Pressable
                  onPress={() => {
                    setFilters(emptyCommunityFilters());
                  }}
                  hitSlop={8}
                >
                  <Text style={[s.igClearFilterTxt, { color: T.blue }]}>清除篩選</Text>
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
                style={[s.igPublishBtn, { backgroundColor: T.btnBg }]}
                hitSlop={6}
              >
                <Text style={[s.igPublishTxt, { color: T.btnText }]}>發表</Text>
              </Pressable>
            </View>
          </View>

          {commLoading && !posts.length ? (
            <View style={s.igEmptyWrap}>
              <ActivityIndicator color={T.text} />
              <Text style={[s.igSubTxt, { marginTop: 10, color: T.sub }]}>載入最新貼文中...</Text>
            </View>
          ) : visiblePosts.length ? (
            visiblePosts.map((c) => {
              const isLiked = hasCommunityPostId(likedPostIds, c.id);
              const isMine = hasCommunityPostId(myPostIds, c.id);
              const avatarChar = String(c.anonName || '').trim().slice(0, 1) || '匿';

              return (
                <View key={c.id} style={[s.igPost, { backgroundColor: T.bg, borderBottomColor: T.border }]}>
                  <View style={s.igPostHeader}>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`查看 ${c.anonName || '匿名美妝控'} 的評論`}
                      onPress={() => openPostDetail(c)}
                      style={s.postAuthorTouch}
                    >
                      <View style={[s.igAvatar, { backgroundColor: T.surface, borderColor: T.border }]}>
                        <Text style={[s.igAvatarTxt, { color: T.text }]}>{avatarChar}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.igAuthorLine, { color: T.text }]}>
                          <Text style={[s.igAuthorName, { color: T.text }]}>{c.anonName || '匿名美妝控'}</Text>
                          <Text style={[s.igAuthorMeta, { color: T.sub }]}> · {stripPersonaSuffix(c.persona)}{communityLevelSuffix(c.level)}</Text>
                        </Text>
                        <Text style={[s.igTimeTxt, { color: T.sub }]}>{formatPostTime(c.timestamp)}</Text>
                      </View>
                    </Pressable>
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

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`查看 ${c.brand} ${c.name} 的完整評論`}
                    onPress={() => openPostDetail(c)}
                    style={s.igPostContent}
                  >
                    <View style={s.igRatingRow}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Ionicons
                          key={n}
                          name={n <= c.rating ? 'star' : 'star-outline'}
                          size={14}
                          color={n <= c.rating ? T.text : T.starOff}
                        />
                      ))}
                    </View>

                    <Text style={[s.igBodyTxt, { color: T.text }]}>{c.text}</Text>

                    {!!c.tags?.length && (
                      <Text style={[s.igHashtagLine, { color: T.link }]}>
                        {c.tags.map((t) => `#${t}`).join('  ')}
                      </Text>
                    )}

                    <View style={{ marginTop: 10 }}>
                      <CommunityProductSummary product={c} T={T} />
                    </View>
                  </Pressable>

                  <View style={s.igActionRow}>
                    <Pressable onPress={() => handleLikePost(c)} style={s.igActionBtn} hitSlop={8}>
                      <Ionicons
                        name={isLiked ? 'heart' : 'heart-outline'}
                        size={23}
                        color={isLiked ? T.heart : T.text}
                      />
                      {c.likes > 0 && (
                        <Text style={[s.igLikeCount, { color: isLiked ? T.heart : T.text }]}>
                          {c.likes}
                        </Text>
                      )}
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openPostDetail(c)}
                      style={s.detailLink}
                      hitSlop={6}
                    >
                      <Text style={{ color: T.sub, fontSize: 13, fontWeight: '600' }}>查看詳情</Text>
                      <Ionicons name="chevron-forward" size={14} color={T.sub} />
                    </Pressable>
                  </View>
                </View>
              );
            })
          ) : (
            <View style={s.igEmptyWrap}>
              <Text style={[s.igEmptyTxt, { color: T.sub }]}>
                {filters.persona !== '全部'
                  ? `目前沒有「${filters.persona}」的相關貼文`
                  : '還沒有符合條件的貼文\n點擊右上角「發表」分享第一篇心得'}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* 篩選彈窗 */}
      <CommunityFilterSheet
        visible={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        filters={filters}
        onApply={setFilters}
        categories={categories}
        posts={posts}
        search={commSearch}
        T={T}
      />

      {/* 完整評論 / 發表 / 編輯：同一個原生 Modal */}
      <CommunityReviewSheet
        showComposer={showCommModal}
        selectedPost={selectedPost}
        editingPost={editingPost}
        form={commForm}
        setForm={setCommForm}
        products={products}
        submitting={commSubmitting}
        liked={!!selectedPost && hasCommunityPostId(likedPostIds, selectedPost.id)}
        isMine={!!selectedPost && hasCommunityPostId(myPostIds, selectedPost.id)}
        onLike={handleLikePost}
        onEdit={openEditCommunityPost}
        onDelete={handleDeleteCommunityPost}
        onClose={() => {
          setSelectedPostId(null);
          setEditingPost(null);
          setShowCommModal(false);
        }}
        onPublish={handlePublishReview}
        T={T}
      />
    </>
  );
};

const s = StyleSheet.create({
  postAuthorTouch: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  detailLink: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 3, paddingVertical: 4, paddingRight: 2 },
  title: { fontSize: 15, color: '#262626', fontWeight: '600' },
  secLabel: { fontSize: 14, fontWeight: '600', color: '#262626', marginTop: 14, marginBottom: 8 },
  igFeedWrap: { marginHorizontal: -16, minHeight: 560 },
  igSearchArea: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10 },
  igSearchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 10, paddingHorizontal: 12, height: 38 },
  igSearchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  igIconBtn: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  igFilterDot: { position: 'absolute', top: 7, right: 4, width: 7, height: 7, borderRadius: 3.5 },
  igStatsStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  igGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP, marginTop: GRID_GAP },
  igGridCell: { width: GRID_SIZE, height: GRID_SIZE, overflow: 'hidden' },
  igGridImg: { width: '100%', height: '100%' },
  igGridFallback: { alignItems: 'center', justifyContent: 'center', padding: 8 },
  igGridBrand: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
  igGridName: { fontSize: 11, textAlign: 'center', marginTop: 3 },
  igGridBadge: { position: 'absolute', top: 6, right: 6, flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 },
  igGridBadgeTxt: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  emptyDraftRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  igHotSearchWrap: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  igHotTitle: { fontSize: 12, fontWeight: '600', marginBottom: 8 },
  igHotRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  igHotWord: { fontSize: 14, fontWeight: '500' },
  igToolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  igCountTxt: { fontSize: 13, fontWeight: '600' },
  igClearFilterTxt: { fontSize: 13, fontWeight: '500' },
  igPublishBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  igPublishTxt: { fontSize: 13, fontWeight: '600' },
  igPost: { borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 14 },
  igPostHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 10 },
  igAvatar: { width: 34, height: 34, borderRadius: 17, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  igAvatarTxt: { fontSize: 14, fontWeight: '600' },
  igAuthorLine: { fontSize: 14 },
  igAuthorName: { fontWeight: '600' },
  igAuthorMeta: { fontWeight: '400' },
  igTimeTxt: { fontSize: 11, marginTop: 1 },
  igPostContent: { paddingHorizontal: 16, marginTop: 10 },
  igRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginBottom: 8 },
  igBodyTxt: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  igHashtagLine: { marginTop: 8, fontSize: 14, fontWeight: '400' },
  igActionRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, marginTop: 10 },
  igActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2, paddingHorizontal: 2 },
  igLikeCount: { fontSize: 14, fontWeight: '600' },
  igEmptyWrap: { paddingVertical: 60, paddingHorizontal: 24, alignItems: 'center' },
  igEmptyTxt: { fontSize: 14, textAlign: 'center', lineHeight: 22 },
  igSubTxt: { fontSize: 13, color: '#8E8E8E' },
  filterModalChip: { backgroundColor: '#F2F2F2', borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
});