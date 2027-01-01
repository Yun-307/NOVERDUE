import React, { useCallback, useEffect, useRef } from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, CommunityPost, PERSONA_OPTIONS, Product, REVIEW_TAGS } from '../theme';
import { normalizePersona } from '../src/communityFilters';
import { formatPrice } from '../src/pricing';
import { communityLevelSuffix } from '../src/communityMetadata';
import { useSheetDrag } from '../hooks/useSheetDrag';

export type CommunityReviewForm = {
  productId: string;
  anonName: string;
  persona: string;
  rating: number;
  tags: string[];
  text: string;
};

type ProductSummary = Pick<Product, 'category' | 'brand' | 'name' | 'price'>;

// No numberOfLines: long brand names and product names must be allowed
// to occupy as many lines as necessary on both the feed and detail screen.
export function CommunityProductSummary({ product, T, showPrice = true }: { product: ProductSummary; T: AppTheme; showPrice?: boolean }) {
  return (
    <View style={[s.productSummary, { backgroundColor: T.inputBg, borderColor: T.border }]}>
      {!!product.category && <Text style={[s.meta, { color: T.sub }]}>{product.category}</Text>}
      {!!product.brand && <Text style={[s.brand, { color: T.text }]}>{product.brand}</Text>}
      <Text style={[s.productName, { color: T.text }]}>{product.name || '未命名商品'}</Text>
      {showPrice && <Text style={[s.priceText, { color: T.sub }]}>{formatPrice(product.price)}</Text>}
    </View>
  );
}

type ComposerProps = {
  editingPost: CommunityPost | null;
  form: CommunityReviewForm;
  setForm: React.Dispatch<React.SetStateAction<CommunityReviewForm>>;
  products: Product[];
  submitting: boolean;
  onClose: () => void;
  onPublish: () => void;
  T: AppTheme;
};

function ReviewComposer({ editingPost, form, setForm, products, submitting, onClose, onPublish, T }: ComposerProps) {
  const { width } = useWindowDimensions();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const focusedField = useRef<'anonName' | 'review' | null>(null);
  const inputPositions = useRef<Partial<Record<'anonName' | 'review', number>>>({});
  const pendingFrame = useRef<number | null>(null);
  const productWidth = Math.max(124, Math.min(236, width - 64));
  const selectedProduct = products.find(p => p.id === form.productId);
  const product = editingPost || selectedProduct;

  // The modal is a separate native window from the main App. Its own
  // keyboard-avoiding view changes the scroll viewport; scroll again
  // after that layout change, not just at the moment the input is tapped.
  const revealInput = useCallback(() => {
    if (!focusedField.current) return;
    if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
    pendingFrame.current = requestAnimationFrame(() => {
      pendingFrame.current = null;
      const field = focusedField.current;
      if (!field) return;
      const y = inputPositions.current[field];
      if (typeof y === 'number') {
        scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
      } else if (field === 'review') {
        scrollRef.current?.scrollToEnd({ animated: true });
      }
    });
  }, []);

  const focusInput = (field: 'anonName' | 'review') => {
    focusedField.current = field;
    revealInput();
  };
  const blurInput = (field: 'anonName' | 'review') => {
    if (focusedField.current === field) focusedField.current = null;
  };

  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', revealInput);
    const changed = Platform.OS === 'ios' ? Keyboard.addListener('keyboardDidChangeFrame', revealInput) : null;
    return () => {
      shown.remove();
      changed?.remove();
      if (pendingFrame.current !== null) cancelAnimationFrame(pendingFrame.current);
    };
  }, [revealInput]);

  const label = (value: string) => <Text style={[s.sectionLabel, { color: T.text }]}>{value}</Text>;
  const chip = (value: string, selected: boolean, onPress: () => void, key = value) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[s.chip, { backgroundColor: selected ? T.btnBg : T.inputBg }]}
    >
      <Text style={{ fontSize: 13, color: selected ? T.btnText : T.text, fontWeight: selected ? '600' : '400' }}>{value}</Text>
    </Pressable>
  );

  return (
    <ScrollView
      ref={scrollRef}
      onLayout={revealInput}
      onContentSizeChange={revealInput}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="none"
      nestedScrollEnabled
      showsVerticalScrollIndicator
      contentContainerStyle={s.formContent}
      style={s.scroll}
    >
      {label(editingPost ? '1. 評論的單品（固定不可更改）' : '1. 選擇要評論的化妝櫃單品')}
      {editingPost ? (
        <CommunityProductSummary product={editingPost} T={T} showPrice={false} />
      ) : (
        <ScrollView horizontal nestedScrollEnabled keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator style={s.productScroller} contentContainerStyle={s.productChoices}>
          {products.map(p => {
            const selected = form.productId === p.id;
            const color = selected ? T.btnText : T.text;
            return (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                accessibilityLabel={`${p.brand} ${p.name}`}
                accessibilityState={{ selected }}
                onPress={() => setForm(f => ({ ...f, productId: p.id }))}
                style={[s.productChoice, { width: productWidth, backgroundColor: selected ? T.btnBg : T.inputBg, borderColor: selected ? T.btnBg : T.border }]}
              >
                <Text style={[s.meta, { color: selected ? T.btnText : T.sub }]}>{p.category}</Text>
                {!!p.brand && <Text style={[s.brand, { color }]}>{p.brand}</Text>}
                <Text style={[s.productName, { color }]}>{p.name || '未命名商品'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
      <View style={[s.priceNote, { backgroundColor: T.inputBg }]}>
        <Text style={[s.brand, { color: T.text }]}>購入價格：{formatPrice(product?.price)}</Text>
        <Text style={[s.meta, { color: T.sub, marginTop: 4 }]}>
          {editingPost ? '保留發表時的價格' : '自動帶入商品資料，若需修改請到商品詳情編輯。此價格將公開顯示。'}
        </Text>
      </View>

      {label('2. 設定匿名身分')}
      <TextInput
        accessibilityLabel="匿名暱稱"
        onLayout={event => { inputPositions.current.anonName = event.nativeEvent.layout.y; }}
        onFocus={() => focusInput('anonName')}
        onBlur={() => blurInput('anonName')}
        value={form.anonName}
        onChangeText={v => setForm(f => ({ ...f, anonName: v }))}
        placeholder="自訂匿名暱稱（留空則顯示「匿名美妝控」）"
        placeholderTextColor={T.sub}
        style={[s.input, { backgroundColor: T.inputBg, color: T.text, marginBottom: 8 }]}
      />
      <View style={s.chips}>
        {PERSONA_OPTIONS.map(p => {
          const persona = normalizePersona(p);
          return chip(persona, form.persona === persona, () => setForm(f => ({ ...f, persona })));
        })}
      </View>

      {label(`3. 整體推薦星級（${form.rating} / 5 星）`)}
      <View style={s.ratingChoices}>
        {[1, 2, 3, 4, 5].map(n => (
          <Pressable
            key={n}
            accessibilityRole="button"
            accessibilityLabel={`${n} 星`}
            accessibilityState={{ selected: form.rating === n }}
            onPress={() => setForm(f => ({ ...f, rating: n }))}
            style={{ padding: 4 }}
          >
            <Ionicons name={n <= form.rating ? 'star' : 'star-outline'} size={28} color={n <= form.rating ? T.text : T.starOff} />
          </Pressable>
        ))}
      </View>

      {label('4. 選擇實測感受標籤（可多選）')}
      <View style={s.chips}>
        {REVIEW_TAGS.map(tag => chip(
          `#${tag}`,
          form.tags.includes(tag),
          () => setForm(f => ({ ...f, tags: f.tags.includes(tag) ? f.tags.filter(t => t !== tag) : [...f.tags, tag] })),
          tag,
        ))}
      </View>

      {label('5. 撰寫總評論心得')}
      <TextInput
        accessibilityLabel="總評論心得"
        value={form.text}
        onChangeText={v => setForm(f => ({ ...f, text: v }))}
        onLayout={event => { inputPositions.current.review = event.nativeEvent.layout.y; }}
        onFocus={() => focusInput('review')}
        onBlur={() => blurInput('review')}
        placeholder="分享質地、持妝度、顯色度或是否會回購..."
        placeholderTextColor={T.sub}
        multiline
        scrollEnabled
        textAlignVertical="top"
        style={[s.input, s.reviewInput, { backgroundColor: T.inputBg, color: T.text }]}
      />
      <View style={s.footer}>
        <Pressable accessibilityRole="button" onPress={onClose} style={[s.footerButton, { backgroundColor: T.inputBg }]}>
          <Text style={[s.actionText, { color: T.text }]}>取消</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onPublish} disabled={submitting} accessibilityState={{ disabled: submitting }} style={[s.footerButton, { backgroundColor: T.btnBg, opacity: submitting ? 0.6 : 1 }]}>
          <Text style={[s.actionText, { color: T.btnText }]}>
            {submitting ? (editingPost ? '儲存中...' : '發佈中...') : editingPost ? '儲存修改' : '發佈貼文'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function formatPostTime(iso: string) {
  const date = new Date(iso);
  if (!iso || Number.isNaN(date.getTime())) return '剛剛';
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

type DetailProps = {
  post: CommunityPost;
  liked: boolean;
  isMine: boolean;
  onLike?: (post: CommunityPost) => void;
  onEdit?: (post: CommunityPost) => void;
  onDelete?: (post: CommunityPost) => void;
  T: AppTheme;
};

export function CommunityPostDetailContent({ post, liked, isMine, onLike, onEdit, onDelete, T }: DetailProps) {
  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.detailContent} nestedScrollEnabled showsVerticalScrollIndicator>
      <View style={s.authorRow}>
        <View style={[s.avatar, { backgroundColor: T.inputBg, borderColor: T.border }]}>
          <Text style={[s.brand, { color: T.text }]}>{String(post.anonName || '匿').trim().slice(0, 1) || '匿'}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.brand, { color: T.text }]}>{post.anonName || '匿名美妝控'}</Text>
          <Text style={[s.meta, { color: T.sub }]}>{normalizePersona(post.persona)}{communityLevelSuffix(post.level)} · {formatPostTime(post.timestamp)}</Text>
        </View>
        {isMine && <Text style={[s.meta, { color: T.sub }]}>我的貼文</Text>}
      </View>
      <View style={s.ratingLine}>
        {[1, 2, 3, 4, 5].map(n => (
          <Ionicons key={n} name={n <= post.rating ? 'star' : 'star-outline'} size={20} color={n <= post.rating ? T.text : T.starOff} />
        ))}
        <Text style={[s.meta, { color: T.sub, marginLeft: 6 }]}>{post.rating} / 5 星</Text>
      </View>
      <CommunityProductSummary product={post} T={T} />
      <Text style={[s.sectionLabel, { color: T.text }]}>實測心得</Text>
      <Text selectable style={[s.reviewBody, { color: T.text }]}>{post.text || '尚未提供心得'}</Text>
      {!!post.tags?.length && (
        <View style={s.chips}>
          {post.tags.map((tag, index) => (
            <View key={`${tag}-${index}`} style={[s.chip, { backgroundColor: T.inputBg }]}>
              <Text style={[s.meta, { color: T.link }]}>#{tag}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={[s.detailActions, { borderTopColor: T.border }]}>
        {onLike ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={liked ? '取消按讚' : '按讚'}
            accessibilityState={{ selected: liked }}
            onPress={() => onLike(post)}
            style={s.detailAction}
          >
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={23} color={liked ? T.heart : T.text} />
            <Text style={[s.actionText, { color: liked ? T.heart : T.text }]}>{post.likes || 0}</Text>
          </Pressable>
        ) : (
          <Text style={[s.meta, { color: T.sub }]}>按讚數：{post.likes || 0}</Text>
        )}
        {isMine && onEdit && (
          <Pressable accessibilityRole="button" style={s.detailAction} onPress={() => onEdit(post)}>
            <Ionicons name="create-outline" size={20} color={T.text} />
            <Text style={[s.actionText, { color: T.text }]}>編輯</Text>
          </Pressable>
        )}
        {isMine && onDelete && (
          <Pressable accessibilityRole="button" style={s.detailAction} onPress={() => onDelete(post)}>
            <Ionicons name="trash-outline" size={20} color={T.heart} />
            <Text style={[s.actionText, { color: T.heart }]}>刪除</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

type Props = ComposerProps & {
  showComposer: boolean;
  selectedPost: CommunityPost | null;
  liked: boolean;
  isMine: boolean;
  onLike: (post: CommunityPost) => void;
  onEdit?: (post: CommunityPost) => void;
  onDelete?: (post: CommunityPost) => void;
};

// Keep detail and editor in a single native Modal; editing a post from
// its detail does not attempt to open a second Modal over the first.
export function CommunityReviewSheet({
  showComposer, selectedPost, liked, isMine, onLike, onEdit, onDelete,
  editingPost, form, setForm, products, submitting, onClose, onPublish, T,
}: Props) {
  const visible = showComposer || selectedPost !== null;
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };
  const { translateY, panHandlers } = useSheetDrag(visible, close);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={s.overlay}>
        <KeyboardAvoidingView
          style={s.keyboardArea}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          enabled={showComposer}
          keyboardVerticalOffset={Platform.OS === 'android' ? (StatusBar.currentHeight ?? 0) : 0}
        >
          <Pressable accessibilityRole="button" accessibilityLabel="關閉彈窗" style={StyleSheet.absoluteFill} onPress={close} />
          <Animated.View accessibilityViewIsModal style={[s.sheet, { backgroundColor: T.mode === 'dark' ? T.surface : '#FFFFFF', transform: [{ translateY }] }]}>
            <View {...panHandlers}>
            <View style={[s.grabber, { backgroundColor: T.border }]} />
            <View style={[s.header, { borderBottomColor: T.border }]}>
              <Text style={[s.title, { color: T.text }]}>{showComposer ? (editingPost ? '編輯貼文' : '發表實測貼文') : '貼文詳情'}</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={close} style={s.closeButton}>
                <Text style={[s.meta, { color: T.sub }]}>關閉</Text>
              </Pressable>
            </View>
            </View>
            {showComposer ? (
              <ReviewComposer
                key={editingPost ? `edit-${editingPost.id}` : 'new'}
                editingPost={editingPost} form={form} setForm={setForm} products={products}
                submitting={submitting} onClose={close} onPublish={() => { Keyboard.dismiss(); onPublish(); }} T={T}
              />
            ) : selectedPost ? (
              <CommunityPostDetailContent key={selectedPost.id} post={selectedPost} liked={liked} isMine={isMine} onLike={onLike} onEdit={onEdit} onDelete={onDelete} T={T} />
            ) : null}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(62, 50, 40, 0.32)' },
  keyboardArea: { flex: 1, justifyContent: 'flex-end' },
  sheet: { height: '92%', maxHeight: '100%', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  grabber: { width: 38, height: 4, borderRadius: 2, marginTop: 10, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 20, fontWeight: '700', flex: 1, marginRight: 12 },
  closeButton: { padding: 4 },
  scroll: { flex: 1, minHeight: 0 },
  formContent: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 20 },
  detailContent: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 24, gap: 10 },
  sectionLabel: { fontSize: 14, fontWeight: '600', marginTop: 16, marginBottom: 8 },
  productSummary: { borderRadius: 10, borderWidth: StyleSheet.hairlineWidth, padding: 11, gap: 3 },
  productScroller: { flexGrow: 0 },
  productChoices: { alignItems: 'stretch', paddingRight: 4, gap: 8 },
  productChoice: { justifyContent: 'flex-start', borderRadius: 10, padding: 12, borderWidth: StyleSheet.hairlineWidth, gap: 4 },
  brand: { fontSize: 14, lineHeight: 20, fontWeight: '600', flexShrink: 1 },
  productName: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  meta: { fontSize: 12, lineHeight: 18, flexShrink: 1 },
  priceText: { fontSize: 13, fontWeight: '600', marginTop: 3 },
  priceNote: { padding: 11, borderRadius: 8, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  ratingChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  input: { borderRadius: 10, padding: 12, fontSize: 15 },
  reviewInput: { height: 116, textAlignVertical: 'top' },
  footer: { flexDirection: 'row', gap: 10, marginTop: 16, marginBottom: 8 },
  footerButton: { flex: 1, paddingVertical: 14, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 14, fontWeight: '600' },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: { height: 42, width: 42, borderRadius: 21, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  ratingLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 3 },
  reviewBody: { fontSize: 16, lineHeight: 25, marginBottom: 6 },
  detailActions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 8 },
  detailAction: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 8, paddingRight: 4 },
});
