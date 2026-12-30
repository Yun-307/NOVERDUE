import React, { useState } from 'react';
import {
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
import { formatPrice } from '../src/pricing';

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

  const likedProducts = products.filter((p) => p.liked);
  const likedPosts = posts.filter((post) => likedPostIds.includes(post.id));

  return (
    <Modal animationType="slide" onRequestClose={onClose} visible={visible}>
      <SafeAreaView
        edges={['top', 'bottom']}
        style={[s.safe, { backgroundColor: T.bg }]}
      >
        {/* 頂部導覽列：左返回、中置中雙分頁 */}
        <View style={[s.header, { borderBottomColor: T.border }]}>
          <Pressable hitSlop={10} onPress={onClose} style={s.backBtn}>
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
                    {!!p.expiry && (
                      <Text style={[s.prodMeta, { color: T.sub }]}>
                        效期 {p.expiry}
                      </Text>
                    )}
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
                <View style={[s.avatar, { backgroundColor: T.surface }]}>
                  <Text style={[s.avatarTxt, { color: T.text }]}>
                    {(post.anonName || '匿').slice(0, 1)}
                  </Text>
                </View>

                <View style={{ flex: 1 }}>
                  <View style={s.postHead}>
                    <Text style={[s.postAuthor, { color: T.text }]}>
                      {post.anonName}
                    </Text>
                    <Text style={[s.postMeta, { color: T.sub }]}>
                      {post.persona} · {post.brand}
                    </Text>
                  </View>
                  <Text style={[s.postProduct, { color: T.text }]}>
                    {post.name}
                  </Text>
                  <Text style={[s.postMeta, { color: T.sub }]}>{formatPrice(post.price)}</Text>
                  <Text style={[s.postBody, { color: T.text }]}>
                    {post.text}
                  </Text>
                  <View style={s.postActions}>
                    <Pressable
                      hitSlop={8}
                      onPress={() => onTogglePostLike(post.id)}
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
      </SafeAreaView>
    </Modal>
  );
};

const s = StyleSheet.create({
  safe: { flex: 1 },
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