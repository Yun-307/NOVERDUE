import React, { useEffect, useState } from 'react';
import {
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, CommunityPost, Product } from '../theme';
import { getEffectiveExpiry, productStatusLabel } from '../src/productExpiry';
import { CommunityPostDetailContent, CommunityProductSummary } from '../components/CommunityReviewSheet';
import { hasCommunityPostId, sameCommunityPostId } from '../src/communityPostIdentity';
import { communityLevelSuffix } from '../src/communityMetadata';
import { useSheetDrag } from '../hooks/useSheetDrag';

type FavTab = 'products' | 'posts';

export const FavoritesScreen = ({
  visible,
  onClose,
  T,
  products,
  posts,
  likedPostIds,
  onToggleProductLike,
  onTogglePostLike,
  onOpenProductDetail,
}: {
  visible: boolean;
  onClose: () => void;
  T: AppTheme;
  products: Product[];
  posts: CommunityPost[];
  likedPostIds: string[];
  onToggleProductLike: (id: string) => void;
  onTogglePostLike: (id: string) => void;
  onOpenProductDetail: (id: string) => void;
}) => {
  const [activeTab, setActiveTab] = useState<FavTab>('products');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const selectedPost = posts.find(post => sameCommunityPostId(post.id, selectedPostId)) ?? null;
  useEffect(() => {
    if (!visible) setSelectedPostId(null);
  }, [visible]);
  const closePost = () => setSelectedPostId(null);
  const { translateY, panHandlers } = useSheetDrag(visible && !!selectedPost, closePost);
  const goBack = () => {
    if (selectedPost) setSelectedPostId(null);
    else onClose();
  };

  const likedProducts = products.filter((p) => p.liked);
  const likedPosts = posts.filter(post => hasCommunityPostId(likedPostIds, post.id));

  return (
    <Modal animationType="slide" onRequestClose={goBack} visible={visible}>
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[s.safe, { backgroundColor: T.bg }]}
      >
        {/* 頂部導覽列：左返回、中置中雙分頁 */}
        <View style={[s.header, { borderBottomColor: T.border }]}>
          <Pressable hitSlop={10} accessibilityRole="button" accessibilityLabel="返回" onPress={goBack} style={s.backBtn}>
            <Ionicons color={T.text} name="chevron-back" size={24} />
          </Pressable>

          <View style={s.tabRow}>
            {(
              [
                ['products', '商品最愛'],
                ['posts', '貼文最愛'],
              ] as [FavTab, string][]
            ).map(([key, label]) => {
              const active = activeTab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setActiveTab(key)}
                  style={s.tabItem}
                >
                  <Text
                    style={[
                      s.tabTxt,
                      {
                        color: active ? T.text : T.sub,
                        fontWeight: active ? '700' : '400',
                      },
                    ]}
                  >
                    {label}
                  </Text>
                  {active && (
                    <View
                      style={[s.tabIndicator, { backgroundColor: T.text }]}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>

          <View style={s.backBtn} />
        </View>

        <ScrollView
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {activeTab === 'products' ? (
            likedProducts.length > 0 ? (
              likedProducts.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => {
                    onClose();
                    onOpenProductDetail(p.id);
                  }}
                  style={[s.prodRow, { borderBottomColor: T.border }]}
                >
                  {p.photo ? (
                    <Image source={{ uri: p.photo }} style={s.prodImg} />
                  ) : (
                    <View
                      style={[
                        s.prodImg,
                        s.prodImgFallback,
                        { backgroundColor: T.surface },
                      ]}
                    >
                      <Ionicons
                        color={T.sub}
                        name="sparkles-outline"
                        size={20}
                      />
                    </View>
                  )}

                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={[s.prodBrand, { color: T.sub }]}
                    >
                      {p.brand} · {p.category}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[s.prodName, { color: T.text }]}
                    >
                      {p.name}
                    </Text>
                    <Text style={[s.prodMeta, { color: T.sub }]}>
                      {productStatusLabel(p.status)} · {getEffectiveExpiry(p) || '效期待補'}
                    </Text>
                  </View>

                  <Pressable
                    hitSlop={10}
                    onPress={(e) => {
                      e.stopPropagation?.();
                      onToggleProductLike(p.id);
                    }}
                    style={s.iconBtn}
                  >
                    <Ionicons color={T.heart} name="heart" size={21} />
                  </Pressable>
                </Pressable>
              ))
            ) : (
              <View style={s.emptyBox}>
                <Ionicons color={T.sub} name="heart-outline" size={36} />
                <Text style={[s.emptyTxt, { color: T.sub }]}>
                  還沒有收藏的商品
                </Text>
              </View>
            )
          ) : likedPosts.length > 0 ? (
            likedPosts.map((post) => (
              <View
                key={post.id}
                style={[s.postRow, { borderBottomColor: T.border }]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="查看貼文詳情"
                  onPress={() => setSelectedPostId(String(post.id))}
                  style={[s.avatar, { backgroundColor: T.surface }]}
                >
                  <Text style={[s.avatarTxt, { color: T.text }]}>
                    {(post.anonName || '匿').slice(0, 1)}
                  </Text>
                </Pressable>

                <View style={{ flex: 1, minWidth: 0 }}>
                  <Pressable accessibilityRole="button" onPress={() => setSelectedPostId(String(post.id))}>
                    <Text style={[s.postAuthor, { color: T.text }]}>{post.anonName || '匿名美妝控'}</Text>
                    <Text style={[s.postMeta, { color: T.sub, marginBottom: 8 }]}>{post.persona}{communityLevelSuffix(post.level)}</Text>
                    <CommunityProductSummary product={post} T={T} />
                    <Text style={[s.postBody, { color: T.text, marginTop: 6 }]}>{post.text}</Text>
                    <Text style={[s.postMeta, { color: T.sub, marginTop: 6 }]}>查看詳情 ›</Text>
                  </Pressable>
                  <View style={s.postActions}>
                    <Pressable
                      hitSlop={8}
                      onPress={() => onTogglePostLike(likedPostIds.find(id => sameCommunityPostId(id, post.id)) ?? post.id)}
                      style={s.likeAction}
                    >
                      <Ionicons color={T.heart} name="heart" size={19} />
                      <Text style={[s.likeCount, { color: T.sub }]}>
                        {post.likes}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))
          ) : (
            <View style={s.emptyBox}>
              <Ionicons color={T.sub} name="heart-outline" size={36} />
              <Text style={[s.emptyTxt, { color: T.sub }]}>
                還沒有按讚的貼文
              </Text>
            </View>
          )}
        </ScrollView>
        {selectedPost && (
          <View style={s.detailOverlay}>
            <Pressable style={StyleSheet.absoluteFill} onPress={closePost} accessibilityLabel="關閉貼文詳情" />
            <Animated.View accessibilityViewIsModal style={[s.detailSheet, { backgroundColor: T.bg, transform: [{ translateY }] }]}>
              <View {...panHandlers} style={s.detailDrag}>
                <View style={[s.detailGrab, { backgroundColor: T.border }]} />
                <View style={s.detailHeader}>
                  <Text style={[s.tabTxt, { color: T.text, fontWeight: '700' }]}>貼文詳情</Text>
                  <Pressable hitSlop={8} onPress={closePost}><Text style={{ color: T.sub }}>關閉</Text></Pressable>
                </View>
              </View>
              <CommunityPostDetailContent
                key={selectedPost.id}
                post={selectedPost}
                liked={hasCommunityPostId(likedPostIds, selectedPost.id)}
                isMine={false}
                T={T}
              />
            </Animated.View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const s = StyleSheet.create({
  safe: { flex: 1 },
  detailOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', backgroundColor: 'rgba(62,50,40,0.32)' },
  detailSheet: { height: '88%', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  detailDrag: { paddingTop: 10, paddingBottom: 8, paddingHorizontal: 20 },
  detailGrab: { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 12 },
  detailHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabRow: { flexDirection: 'row', alignItems: 'center', gap: 28 },
  tabItem: { alignItems: 'center', paddingVertical: 6 },
  tabTxt: { fontSize: 16, letterSpacing: 0.3 },
  tabIndicator: { marginTop: 4, width: 22, height: 2, borderRadius: 2 },
  scrollContent: { paddingBottom: 32 },
  prodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  prodImg: { width: 54, height: 54, borderRadius: 10 },
  prodImgFallback: { alignItems: 'center', justifyContent: 'center' },
  prodBrand: { fontSize: 12, marginBottom: 2 },
  prodName: { fontSize: 15, fontWeight: '600' },
  prodMeta: { fontSize: 12, marginTop: 2 },
  iconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTxt: { fontSize: 14, fontWeight: '700' },
  postHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 2,
  },
  postAuthor: { fontSize: 14, fontWeight: '700' },
  postMeta: { fontSize: 12 },
  postProduct: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
  postBody: { fontSize: 14, lineHeight: 20 },
  postActions: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  likeAction: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  likeCount: { fontSize: 12 },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 120,
    gap: 10,
  },
  emptyTxt: { fontSize: 14 },
});