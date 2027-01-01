import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { APP_THEMES, AppTheme, HEISEI, Product, ThemeMode } from '../theme';
import { formatPrice } from '../src/pricing';
import { getEffectiveExpiry, getProductDaysLeft, isProductExpiring, productStatusLabel } from '../src/productExpiry';
import type { ProductTab } from '../src/productExpiry';

type AppProduct = Product & { useCount?: number };

const CAT_BAR_COLORS = [
  HEISEI.colors.pink,
  HEISEI.colors.melon,
  HEISEI.colors.yellow,
  HEISEI.colors.lilac,
  HEISEI.colors.sky,
  '#F5B994',
  '#B7C9D3',
];

const isInCategory = (p: AppProduct, cat: string) =>
  cat === '全部' || p.category === cat || (Array.isArray(p.collections) && p.collections.includes(cat));

type Props = {
  subProd: ProductTab;
  products: AppProduct[];
  categories: string[];
  activeCat: string;
  setActiveCat: React.Dispatch<React.SetStateAction<string>>;
  onToggleLike: (id: string, currentlyLiked?: boolean) => void;
  onOpenProductDetail: (id: string, returnTo?: 'manage' | 'catEdit') => void;
  onUpdateProducts: (updater: (prev: AppProduct[]) => AppProduct[]) => void;
  onAddCategory: (name: string) => void;
  onRenameCategory: (oldName: string, newName: string) => void;
  onDeleteCategory: (catName: string) => void;
  showManagePage: boolean;
  setShowManagePage: React.Dispatch<React.SetStateAction<boolean>>;
  showCatEditPage: boolean;
  setShowCatEditPage: React.Dispatch<React.SetStateAction<boolean>>;
  showToast: (msg: string) => void;
  themeMode?: ThemeMode;
  T?: AppTheme;
};

export const ProductsScreen: React.FC<Props> = ({
  subProd,
  products,
  categories,
  activeCat,
  setActiveCat,
  onToggleLike,
  onOpenProductDetail,
  onUpdateProducts,
  onAddCategory,
  onRenameCategory,
  onDeleteCategory,
  showManagePage,
  setShowManagePage,
  showCatEditPage,
  setShowCatEditPage,
  showToast,
  T = APP_THEMES.warm,
}) => {
  const [search, setSearch] = useState('');

  // 管理頁狀態
  const [manageSelectMode, setManageSelectMode] = useState(false);
  const [selectedManageIds, setSelectedManageIds] = useState<string[]>([]);
  const [showMoveCatModal, setShowMoveCatModal] = useState(false);

  // 分類編輯頁狀態
  const [catEditDetailName, setCatEditDetailName] = useState<string | null>(null);
  const [catEditSelectMode, setCatEditSelectMode] = useState(false);
  const [selectedCatEditIds, setSelectedCatEditIds] = useState<string[]>([]);
  const [catModalMode, setCatModalMode] = useState<'none' | 'add' | 'rename'>('none');
  const [catInputText, setCatInputText] = useState('');
  const [renamingCatName, setRenamingCatName] = useState<string | null>(null);

  const manageProducts = useMemo(() => {
    return [...products].sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
  }, [products]);

  const catEditDetailProducts = useMemo(() => {
    if (!catEditDetailName) return [];
    return manageProducts.filter((p) => isInCategory(p, catEditDetailName));
  }, [manageProducts, catEditDetailName]);

  const visibleProducts = products.filter((p) => {
  const matchTab =
    subProd === 'all' ||
    (subProd === 'expiring' ? isProductExpiring(p) : p.status === subProd);
  return (
    matchTab &&
    (!search || `${p.brand}${p.name}${p.category}`.toLowerCase().includes(search.toLowerCase()))
  );
});

  const closeManagePage = () => {
    setShowManagePage(false);
    setManageSelectMode(false);
    setSelectedManageIds([]);
    setShowMoveCatModal(false);
  };

  const openCatEditPage = () => {
    setCatEditDetailName(null);
    setCatEditSelectMode(false);
    setSelectedCatEditIds([]);
    setShowCatEditPage(true);
  };

  const closeCatEditPage = () => {
    setShowCatEditPage(false);
    setCatEditDetailName(null);
    setCatEditSelectMode(false);
    setSelectedCatEditIds([]);
    setCatModalMode('none');
  };

  const toggleManageSelect = (id: string) => {
    setSelectedManageIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleCatEditSelect = (id: string) => {
    setSelectedCatEditIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBatchDiscard = () => {
    if (!selectedManageIds.length) return;
    Alert.alert(
      '標記已丟棄（已空瓶）',
      `確定要將已選取的 ${selectedManageIds.length} 件商品標記為已空瓶嗎？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '確定標記',
          onPress: () => {
            const count = selectedManageIds.length;
            onUpdateProducts((prev) =>
              prev.map((p) =>
                selectedManageIds.includes(p.id) ? { ...p, status: 'finished' as const } : p
              )
            );
            setSelectedManageIds([]);
            setManageSelectMode(false);
            showToast(`已將 ${count} 件商品標記為已空瓶`);
          },
        },
      ]
    );
  };

  const handleBatchMoveToCategory = (targetCat: string) => {
    if (!selectedManageIds.length) return;
    const count = selectedManageIds.length;
    onUpdateProducts((prev) =>
      prev.map((p) => {
        if (!selectedManageIds.includes(p.id)) return p;
        const curCols = Array.isArray(p.collections) ? p.collections : [];
        if (curCols.includes(targetCat)) return p;
        return { ...p, collections: [...curCols, targetCat] };
      })
    );
    setShowMoveCatModal(false);
    setSelectedManageIds([]);
    setManageSelectMode(false);
    showToast(`已將 ${count} 件商品加入「${targetCat}」分類`);
  };

  const handleAddCategoryInPage = () => {
    const t = catInputText.trim();
    if (!t) return;
    if (categories.includes(t)) {
      Alert.alert('分類已存在', `「${t}」已經在分類清單中囉！`);
      return;
    }
    onAddCategory(t);
    setCatInputText('');
    setCatModalMode('none');
    showToast(`已新增分類「${t}」`);
  };

  const handleRenameCategoryInPage = () => {
    const oldName = renamingCatName;
    const newName = catInputText.trim();
    if (!oldName || !newName) return;
    if (oldName === newName) {
      setCatModalMode('none');
      return;
    }
    if (categories.includes(newName)) {
      Alert.alert('名稱重複', `「${newName}」已經存在，請換一個名稱！`);
      return;
    }
    onRenameCategory(oldName, newName);
    if (catEditDetailName === oldName) setCatEditDetailName(newName);
    setRenamingCatName(null);
    setCatInputText('');
    setCatModalMode('none');
    showToast(`已將「${oldName}」更名為「${newName}」`);
  };

  const confirmDeleteCategory = (catName: string) => {
    Alert.alert(
      '刪除分類',
      `確定要刪除「${catName}」嗎？分類內的商品會保留在「全部」中，不會被刪除。`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '刪除',
          style: 'destructive',
          onPress: () => {
            onDeleteCategory(catName);
            if (catEditDetailName === catName) setCatEditDetailName(null);
            showToast(`已刪除分類「${catName}」`);
          },
        },
      ]
    );
  };

  const handleBatchRemoveFromCat = () => {
    if (!catEditDetailName || !selectedCatEditIds.length) return;
    const count = selectedCatEditIds.length;
    onUpdateProducts((prev) =>
      prev.map((p) => {
        if (!selectedCatEditIds.includes(p.id)) return p;
        return {
          ...p,
          collections: Array.isArray(p.collections)
            ? p.collections.filter((c) => c !== catEditDetailName)
            : p.collections,
          category: p.category === catEditDetailName ? '未分類' : p.category,
        };
      })
    );
    setSelectedCatEditIds([]);
    setCatEditSelectMode(false);
    showToast(`已從「${catEditDetailName}」移出 ${count} 件商品`);
  };

  const handleCatDetailBatchDiscard = () => {
    if (!selectedCatEditIds.length) return;
    const count = selectedCatEditIds.length;
    Alert.alert(
      '標記已丟棄（已空瓶）',
      `確定要將已選取的 ${count} 件商品標記為已空瓶嗎？`,
      [
        { text: '取消', style: 'cancel' },
        {
          text: '確定標記',
          onPress: () => {
            onUpdateProducts((prev) =>
              prev.map((p) =>
                selectedCatEditIds.includes(p.id) ? { ...p, status: 'finished' as const } : p
              )
            );
            setSelectedCatEditIds([]);
            setCatEditSelectMode(false);
            showToast(`已將 ${count} 件商品標記為已空瓶`);
          },
        },
      ]
    );
  };

  return (
    <View style={[s.pageWrap, { backgroundColor: T.bg }]}>
      {/* 收藏集只顯示原本的「我的分類」；其他頁籤只顯示商品。 */}
      {subProd !== 'collections' && <View style={s.searchArea}>
        <View style={[s.searchBox, { backgroundColor: T.inputBg }]}>
          <Ionicons name="search" size={16} color={T.sub} style={{ marginRight: 8 }} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="搜尋商品或分類..."
            placeholderTextColor={T.sub}
            style={[s.searchInput, { color: T.text }]}
          />
          {!!search && (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={T.sub} />
            </Pressable>
          )}
        </View>
        <Pressable
          onPress={() => setShowManagePage(true)}
          style={[s.manageIconBtn, { backgroundColor: T.inputBg }]}
          accessibilityRole="button"
          accessibilityLabel="管理商品"
          hitSlop={8}
        >
          <Ionicons name="create-outline" size={18} color={T.text} />
        </Pressable>
      </View>}

      {/* 我的分類僅在收藏集頁籤呈現 */}
      {subProd === 'collections' && <View style={[s.section, { borderBottomColor: T.border }]}>
        <View style={s.secRow}>
          <Text style={[s.secTitle, { color: T.text }]}>我的分類</Text>
          <Pressable onPress={openCatEditPage} hitSlop={8}>
            <Text style={[s.linkTxt, { color: T.blue }]}>查看全部</Text>
          </Pressable>
        </View>

        <View style={s.catPreviewGrid}>
          {categories.slice(0, 4).map((cat, idx) => {
            const isSelected = false;
            const coverPhoto = products.find((p) => isInCategory(p, cat) && !!p.photo)?.photo;
            const categoryCount = products.filter((p) => isInCategory(p, cat)).length;
            return (
              <Pressable
                key={cat}
                onPress={() => { openCatEditPage(); setCatEditDetailName(cat); }}
                style={({ pressed }) => [
                  s.catPreviewCard,
                  {
                    backgroundColor: isSelected ? T.btnBg : T.surface,
                    borderColor: isSelected ? T.btnBg : T.border,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <View
                  style={[
                    s.catMiniThumb,
                    { backgroundColor: CAT_BAR_COLORS[idx % CAT_BAR_COLORS.length] },
                  ]}
                >
                  {coverPhoto ? (
                    <Image source={{ uri: coverPhoto }} style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <Text style={{ fontSize: 11, fontWeight: '700', color: 'rgba(60,50,40,0.65)' }}>
                      {cat.slice(0, 2)}
                    </Text>
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[s.title, { color: isSelected ? T.btnText : T.text }]}
                    numberOfLines={1}
                  >
                    {cat}
                  </Text>
                  <Text style={[s.sub, { color: isSelected ? T.btnText : T.sub }]}>
                    {categoryCount} 件
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>}

      {/* 全部／已空瓶／快到期：不顯示我的分類 */}
      {subProd !== 'collections' && <View style={s.sectionNoBorder}>
        <View style={s.secRow}>
          <Text style={[s.secTitle, { color: T.text }]}>
            {subProd === 'all' ? '全部單品' : subProd === 'finished' ? '已空瓶單品' : subProd === 'unopened' ? '未開封單品' : subProd === 'using' ? '使用中單品' : '快到期／已過期單品'}
          </Text>
          <Pressable
            onPress={() => setShowManagePage(true)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="管理全部單品"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 6 }}
          >
            <Ionicons name="settings-outline" size={16} color={T.blue} />
            <Text style={[s.linkTxt, { color: T.blue }]}>管理</Text>
          </Pressable>
        </View>

        {visibleProducts.length ? (
          <View style={s.prodGrid}>
            {visibleProducts.map((p) => {
              const isFinished = p.status === 'finished';
              const effective = getEffectiveExpiry(p);
              const daysLeft = getProductDaysLeft(p);
              const isExpired = !isFinished && !!effective && daysLeft < 0;
              const isSoon = !isFinished && !!effective && daysLeft >= 0 && daysLeft <= 30;
              return (
                <Pressable
                  key={p.id}
                  onPress={() => onOpenProductDetail(p.id)}
                  style={[s.prodCard, { backgroundColor: T.bg }]}
                >
                  <View style={[s.prodImgBox, { backgroundColor: T.surface, borderColor: T.border }]}>
                    {p.photo ? (
                      <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                    ) : (
                      <Text style={[s.title, { color: T.sub }]}>
                        {p.brand.slice(0, 2).toUpperCase() || 'HR'}
                      </Text>
                    )}
                    <Pressable
                      onPress={(e) => {
                        e.stopPropagation?.();
                        onToggleLike(p.id, p.liked);
                      }}
                      style={[s.favCircle, { backgroundColor: T.bg, borderColor: T.border }]}
                      hitSlop={6}
                    >
                      <Ionicons
                        name={p.liked ? 'heart' : 'heart-outline'}
                        size={14}
                        color={p.liked ? T.heart : T.text}
                      />
                    </Pressable>
                  </View>
                  <Text style={[s.sub, { color: T.sub }]} numberOfLines={1}>
                    {p.brand} · {p.category}
                  </Text>
                  <Text style={[s.title, { marginVertical: 2, color: T.text }]} numberOfLines={1}>
                    {p.name}
                  </Text>
                  <Text style={[s.sub, { color: T.sub, marginBottom: 3 }]} numberOfLines={1}>{formatPrice(p.price)}</Text>
                  <View style={s.row}>
                    <Text style={[s.sub, { color: T.sub }]}>{p.zone}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 }}>
                      {isExpired && (
                        <View
                          accessibilityLabel="已過期紅點"
                          style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#E53935' }}
                        />
                      )}
                      <Text
                        numberOfLines={1}
                        style={[
                          s.statusTxt,
                          { color: isExpired ? '#D32F2F' : isSoon ? T.heart : isFinished ? T.text : T.sub },
                        ]}
                      >
                        {isExpired ? `已過期 ${Math.abs(daysLeft)} 天` : productStatusLabel(p.status)}
                      </Text>
                    </View>
                  </View>
                  <Text style={[s.sub, { color: T.sub, marginTop: 3 }]}>{isExpired ? productStatusLabel(p.status) + ' · ' : ''}{effective || '效期待補'}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={s.emptyWrap}>
            <Text style={[s.muted, { color: T.sub }]}>
              尚無符合條件的商品，點擊右上角 + 新增單品
            </Text>
          </View>
        )}
      </View>}

      {/* 獨立管理新頁面 Modal */}
      <Modal visible={showManagePage} animationType="slide" onRequestClose={closeManagePage}>
        <SafeAreaView style={{ flex: 1, backgroundColor: T.bg }} edges={['top', 'bottom']}>
          <View style={[s.modalHeader, { borderBottomColor: T.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable onPress={closeManagePage} style={{ paddingVertical: 8, paddingRight: 14 }}>
                <Text style={[s.backTxt, { color: T.text }]}>← 返回</Text>
              </Pressable>
              <Text style={[s.headerTitle, { color: T.text }]}>
                {manageSelectMode ? `已選 ${selectedManageIds.length} 件` : `全部商品（${manageProducts.length}）`}
              </Text>
            </View>
            <Pressable
              onPress={() => {
                if (manageSelectMode) {
                  setManageSelectMode(false);
                  setSelectedManageIds([]);
                } else {
                  setManageSelectMode(true);
                }
              }}
              style={[
                s.headerActionBtn,
                { backgroundColor: manageSelectMode ? T.btnBg : T.inputBg },
              ]}
            >
              <Text style={[s.headerActionTxt, { color: manageSelectMode ? T.btnText : T.text }]}>
                {manageSelectMode ? '取消' : '選取'}
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: manageSelectMode ? 88 : 16 }}>
            {manageProducts.length > 0 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                {manageProducts.map((p) => {
                  const isFinished = p.status === 'finished';
                  const isSelected = selectedManageIds.includes(p.id);
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        if (manageSelectMode) {
                          toggleManageSelect(p.id);
                        } else {
                          setShowManagePage(false);
                          onOpenProductDetail(p.id, 'manage');
                        }
                      }}
                      style={({ pressed }) => [{ width: '33.333%' }, pressed && { opacity: 0.75 }]}
                    >
                      <View style={[s.gridCell, { backgroundColor: T.surface, borderColor: T.bg }]}>
                        {p.photo ? (
                          <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                        ) : (
                          <Text style={{ fontSize: 15, fontWeight: '700', color: T.sub }}>
                            {p.brand.slice(0, 2).toUpperCase() || 'HR'}
                          </Text>
                        )}
                        {(isFinished || p.status === 'unopened') && (
                          <View style={s.gridEmptyBadge}>
                            <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>{isFinished ? '空瓶' : '未開封'}</Text>
                          </View>
                        )}
                        {manageSelectMode && (
                          <>
                            {isSelected && <View style={s.gridOverlay} />}
                            <View
                              style={[
                                s.gridCheck,
                                isSelected && { backgroundColor: T.btnBg, borderColor: T.btnText },
                              ]}
                            >
                              {isSelected && <Ionicons name="checkmark" size={14} color={T.btnText} />}
                            </View>
                          </>
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={[s.emptyCenterTxt, { color: T.sub }]}>目前沒有商品</Text>
            )}
          </ScrollView>

          {manageSelectMode && (
            <View style={[s.bottomBar, { backgroundColor: T.bg, borderTopColor: T.border }]}>
              <Pressable
                onPress={handleBatchDiscard}
                disabled={!selectedManageIds.length}
                style={[
                  s.bottomBtn,
                  { backgroundColor: T.inputBg },
                  !selectedManageIds.length && { opacity: 0.45 },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: T.text }}>
                  已丟棄（{selectedManageIds.length}）
                </Text>
              </Pressable>
              <Pressable
                onPress={() => selectedManageIds.length && setShowMoveCatModal(true)}
                disabled={!selectedManageIds.length}
                style={[
                  s.bottomBtn,
                  { backgroundColor: T.btnBg },
                  !selectedManageIds.length && { opacity: 0.45 },
                ]}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: T.btnText }}>
                  移到分類（{selectedManageIds.length}）
                </Text>
              </Pressable>
            </View>
          )}

          <Modal visible={showMoveCatModal} transparent animationType="fade" onRequestClose={() => setShowMoveCatModal(false)}>
            <Pressable onPress={() => setShowMoveCatModal(false)} style={s.modalMask}>
              <Pressable onPress={(e) => e.stopPropagation?.()} style={[s.dialogCard, { backgroundColor: T.surface }]}>
                <Text style={[s.headerTitle, { marginBottom: 4, color: T.text }]}>加入至分類標籤</Text>
                <Text style={[s.sub, { marginBottom: 14, color: T.sub }]}>
                  已選 {selectedManageIds.length} 件商品（保留原本主分類）
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
                  {categories.map((cat) => (
                    <Pressable
                      key={cat}
                      onPress={() => handleBatchMoveToCategory(cat)}
                      style={[s.moveCatChip, { backgroundColor: T.inputBg }]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '500', color: T.text }}>{cat}</Text>
                    </Pressable>
                  ))}
                </View>
                <Pressable onPress={() => setShowMoveCatModal(false)} style={[s.btnCancelFull, { backgroundColor: T.inputBg }]}>
                  <Text style={[s.title, { color: T.text }]}>取消</Text>
                </Pressable>
              </Pressable>
            </Pressable>
          </Modal>
        </SafeAreaView>
      </Modal>

      {/* 獨立「分類編輯」頁面 Modal */}
      <Modal
        visible={showCatEditPage}
        animationType="slide"
        onRequestClose={() => {
          if (catEditDetailName) {
            setCatEditDetailName(null);
            setCatEditSelectMode(false);
            setSelectedCatEditIds([]);
          } else {
            closeCatEditPage();
          }
        }}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: T.bg }} edges={['top', 'bottom']}>
          <View style={[s.modalHeader, { borderBottomColor: T.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
              <Pressable
                onPress={() => {
                  if (catEditDetailName) {
                    setCatEditDetailName(null);
                    setCatEditSelectMode(false);
                    setSelectedCatEditIds([]);
                  } else {
                    closeCatEditPage();
                  }
                }}
                style={{ paddingVertical: 8, paddingRight: 14 }}
              >
                <Text style={[s.backTxt, { color: T.text }]}>← 返回</Text>
              </Pressable>
              <Text style={[s.headerTitle, { color: T.text }]} numberOfLines={1}>
                {catEditDetailName
                  ? catEditSelectMode
                    ? `已選 ${selectedCatEditIds.length} 件`
                    : `${catEditDetailName}（${catEditDetailProducts.length}）`
                  : `我的分類（${categories.length}）`}
              </Text>
            </View>

            {catEditDetailName ? (
              <Pressable
                onPress={() => {
                  if (catEditSelectMode) {
                    setCatEditSelectMode(false);
                    setSelectedCatEditIds([]);
                  } else {
                    setCatEditSelectMode(true);
                  }
                }}
                style={[
                  s.headerActionBtn,
                  { backgroundColor: catEditSelectMode ? T.btnBg : T.inputBg },
                ]}
              >
                <Text style={[s.headerActionTxt, { color: catEditSelectMode ? T.btnText : T.text }]}>
                  {catEditSelectMode ? '取消' : '選取'}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  setCatInputText('');
                  setRenamingCatName(null);
                  setCatModalMode('add');
                }}
                style={[s.headerActionBtn, { backgroundColor: T.btnBg }]}
              >
                <Text style={[s.headerActionTxt, { color: T.btnText }]}>+ 新增</Text>
              </Pressable>
            )}
          </View>

          {!catEditDetailName ? (
            <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 28 }}>
              {categories.length > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 }}>
                  {categories.map((cat, idx) => {
                    const itemsInCat = manageProducts.filter((p) => isInCategory(p, cat));
                    const coverPhoto = itemsInCat.find((p) => !!p.photo)?.photo;
                    return (
                      <Pressable
                        key={cat}
                        onPress={() => {
                          setCatEditDetailName(cat);
                          setCatEditSelectMode(false);
                          setSelectedCatEditIds([]);
                        }}
                        style={({ pressed }) => [{ width: '48.2%' }, pressed && { opacity: 0.85 }]}
                      >
                        <View
                          style={[
                            s.albumCover,
                            { backgroundColor: CAT_BAR_COLORS[idx % CAT_BAR_COLORS.length] },
                          ]}
                        >
                          {coverPhoto ? (
                            <Image source={{ uri: coverPhoto }} style={{ width: '100%', height: '100%' }} />
                          ) : (
                            <Text style={{ fontSize: 20, fontWeight: '700', color: 'rgba(60,50,40,0.45)' }}>
                              {cat.slice(0, 2)}
                            </Text>
                          )}
                          <Pressable
                            onPress={(e) => {
                              e.stopPropagation?.();
                              Alert.alert(`編輯「${cat}」`, '請選擇要執行的操作', [
                                {
                                  text: '重新命名',
                                  onPress: () => {
                                    setRenamingCatName(cat);
                                    setCatInputText(cat);
                                    setCatModalMode('rename');
                                  },
                                },
                                { text: '刪除分類', style: 'destructive', onPress: () => confirmDeleteCategory(cat) },
                                { text: '取消', style: 'cancel' },
                              ]);
                            }}
                            hitSlop={6}
                            style={[s.albumMoreBtn, { backgroundColor: T.bg }]}
                          >
                            <Ionicons name="ellipsis-horizontal" size={16} color={T.text} />
                          </Pressable>
                        </View>
                        <View style={s.albumMeta}>
                          <Text style={[s.title, { flex: 1, color: T.text }]} numberOfLines={1}>{cat}</Text>
                          <Text style={[s.sub, { color: T.sub }]}>{itemsInCat.length}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <Text style={[s.emptyCenterTxt, { color: T.sub }]}>
                  目前沒有分類，點擊右上角「+ 新增」建立第一個分類吧！
                </Text>
              )}
            </ScrollView>
          ) : (
            <>
              <ScrollView contentContainerStyle={{ paddingBottom: catEditSelectMode ? 88 : 16 }}>
                {catEditDetailProducts.length > 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                    {catEditDetailProducts.map((p) => {
                      const isFinished = p.status === 'finished';
                      const isSelected = selectedCatEditIds.includes(p.id);
                      return (
                        <Pressable
                          key={p.id}
                          onPress={() => {
                            if (catEditSelectMode) {
                              toggleCatEditSelect(p.id);
                            } else {
                              setShowCatEditPage(false);
                              onOpenProductDetail(p.id, 'catEdit');
                            }
                          }}
                          style={({ pressed }) => [{ width: '33.333%' }, pressed && { opacity: 0.75 }]}
                        >
                          <View style={[s.gridCell, { backgroundColor: T.surface, borderColor: T.bg }]}>
                            {p.photo ? (
                              <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                            ) : (
                              <Text style={{ fontSize: 15, fontWeight: '700', color: T.sub }}>
                                {p.brand.slice(0, 2).toUpperCase() || 'HR'}
                              </Text>
                            )}
                            {(isFinished || p.status === 'unopened') && (
                              <View style={s.gridEmptyBadge}>
                                <Text style={{ fontSize: 10, fontWeight: '700', color: '#FFFFFF' }}>{isFinished ? '空瓶' : '未開封'}</Text>
                              </View>
                            )}
                            {catEditSelectMode && (
                              <>
                                {isSelected && <View style={s.gridOverlay} />}
                                <View
                                  style={[
                                    s.gridCheck,
                                    isSelected && { backgroundColor: T.btnBg, borderColor: T.btnText },
                                  ]}
                                >
                                  {isSelected && <Ionicons name="checkmark" size={14} color={T.btnText} />}
                                </View>
                              </>
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : (
                  <Text style={[s.emptyCenterTxt, { color: T.sub }]}>
                    「{catEditDetailName}」目前還沒有收藏的商品
                  </Text>
                )}
              </ScrollView>

              {catEditSelectMode && (
                <View style={[s.bottomBar, { backgroundColor: T.bg, borderTopColor: T.border }]}>
                  <Pressable
                    onPress={handleCatDetailBatchDiscard}
                    disabled={!selectedCatEditIds.length}
                    style={[
                      s.bottomBtn,
                      { backgroundColor: T.inputBg },
                      !selectedCatEditIds.length && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '600', color: T.text }}>
                      已丟棄（{selectedCatEditIds.length}）
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleBatchRemoveFromCat}
                    disabled={!selectedCatEditIds.length}
                    style={[
                      s.bottomBtn,
                      { backgroundColor: T.btnBg },
                      !selectedCatEditIds.length && { opacity: 0.45 },
                    ]}
                  >
                    <Text style={{ fontSize: 14, fontWeight: '600', color: T.btnText }}>
                      移出此分類（{selectedCatEditIds.length}）
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          )}

          <Modal visible={catModalMode !== 'none'} transparent animationType="fade" onRequestClose={() => setCatModalMode('none')}>
            <Pressable onPress={() => setCatModalMode('none')} style={s.modalMask}>
              <Pressable onPress={(e) => e.stopPropagation?.()} style={[s.dialogCard, { backgroundColor: T.surface }]}>
                <Text style={[s.headerTitle, { marginBottom: 12, color: T.text }]}>
                  {catModalMode === 'rename' ? `重新命名「${renamingCatName}」` : '新增商品分類'}
                </Text>
                <TextInput
                  value={catInputText}
                  onChangeText={setCatInputText}
                  placeholder="輸入分類名稱（例如：香氛、防曬）"
                  placeholderTextColor={T.sub}
                  autoFocus
                  style={[s.input, { marginBottom: 16, backgroundColor: T.inputBg, color: T.text }]}
                />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Pressable onPress={() => setCatModalMode('none')} style={[s.btnCancel, { backgroundColor: T.inputBg }]}>
                    <Text style={[s.title, { color: T.text }]}>取消</Text>
                  </Pressable>
                  <Pressable
                    onPress={catModalMode === 'rename' ? handleRenameCategoryInPage : handleAddCategoryInPage}
                    style={[s.btnConfirm, { backgroundColor: T.btnBg }]}
                  >
                    <Text style={[s.title, { color: T.btnText }]}>
                      {catModalMode === 'rename' ? '確認更名' : '確認新增'}
                    </Text>
                  </Pressable>
                </View>
              </Pressable>
            </Pressable>
          </Modal>
        </SafeAreaView>
      </Modal>
    </View>
  );
};

const s = StyleSheet.create({
  pageWrap: { marginHorizontal: -16, minHeight: 560 },
  searchArea: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 10, paddingHorizontal: 12, height: 38 },
  manageIconBtn: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 0 },
  section: { paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  sectionNoBorder: { paddingHorizontal: 16, paddingVertical: 14 },
  title: { fontSize: 15, fontWeight: '600' },
  sub: { fontSize: 12, fontWeight: '400' },
  muted: { fontSize: 14, fontWeight: '400' },
  linkTxt: { fontSize: 13, fontWeight: '600' },
  statusTxt: { fontSize: 11, fontWeight: '500' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  secTitle: { fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  catPreviewGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  catPreviewCard: {
    width: '48.2%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  catMiniThumb: {
    width: 34,
    height: 34,
    borderRadius: 8,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prodGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 16 },
  prodCard: { width: '48.2%' },
  prodImgBox: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  favCircle: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: { paddingVertical: 40, alignItems: 'center' },
  emptyCenterTxt: { fontSize: 14, textAlign: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backTxt: { fontSize: 15, fontWeight: '600' },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerActionBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  headerActionTxt: { fontSize: 13, fontWeight: '600' },
  gridCell: {
    aspectRatio: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  gridEmptyBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  gridOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  gridCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  bottomBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalMask: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  dialogCard: { borderRadius: 14, padding: 20 },
  moveCatChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  btnCancelFull: { paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  albumCover: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumMoreBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  albumMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    gap: 6,
  },
  input: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btnCancel: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center' },
  btnConfirm: { flex: 1, paddingVertical: 13, borderRadius: 10, alignItems: 'center' },
});