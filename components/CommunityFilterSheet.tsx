import React, { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, CommunityPost, PERSONA_OPTIONS } from '../theme';
import {
  CommunityFilters, communitySortOptions, emptyCommunityFilters,
  filterCommunityPosts, normalizePersona, priceRangeError,
} from '../src/communityFilters';
import { SheetModal } from './HeiseiUI';

type Props = {
  visible: boolean;
  onClose: () => void;
  filters: CommunityFilters;
  onApply: (filters: CommunityFilters) => void;
  categories: string[];
  posts: CommunityPost[];
  search: string;
  T: AppTheme;
};

export function CommunityFilterSheet({ visible, onClose, filters, onApply, categories, posts, search, T }: Props) {
  const [draft, setDraft] = useState(filters);
  useEffect(() => { if (visible) setDraft(filters); }, [visible, filters]);
  const error = priceRangeError(draft);
  const count = error ? 0 : filterCommunityPosts(posts, draft, search).length;
  const categoryOptions = Array.from(new Set(['全部', ...categories, ...posts.map(p => p.category).filter(Boolean)]));
  const personaOptions = Array.from(new Set(['全部', ...PERSONA_OPTIONS.map(normalizePersona)]));
  const chip = (label: string, selected: boolean, onPress: () => void, key = label) => (
    <Pressable
      key={key}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? T.btnBg : T.inputBg, borderColor: selected ? T.btnBg : T.border }]}
    >
      <Text style={{ color: selected ? T.btnText : T.text, fontSize: 13, fontWeight: selected ? '600' : '400' }}>{label}</Text>
    </Pressable>
  );
  const close = () => { Keyboard.dismiss(); onClose(); };
  return (
    <SheetModal visible={visible} onClose={close} title="篩選貼文" maxHeight="92%" bg={T.surface} titleColor={T.text}>
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.scroll}>
        <Text style={[styles.label, { color: T.text }]}>商品分類</Text>
        <View style={styles.chips}>
          {categoryOptions.map(c => chip(c, draft.category === c, () => setDraft(d => ({ ...d, category: c }))))}
        </View>
        <Text style={[styles.label, { color: T.text }]}>使用者膚質</Text>
        <View style={styles.chips}>
          {personaOptions.map(p => chip(p, draft.persona === p, () => setDraft(d => ({ ...d, persona: p }))))}
        </View>
        <View style={[styles.divider, { backgroundColor: T.border }]} />
        <Text style={[styles.label, { color: T.text }]}>推薦星級</Text>
        <View style={styles.chips}>
          {chip('不限', draft.rating === 0, () => setDraft(d => ({ ...d, rating: 0 })))}
          {[5, 4, 3, 2, 1].map(n => {
            const selected = draft.rating === n;
            return (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} 星`} accessibilityState={{ selected }}
                onPress={() => setDraft(d => ({ ...d, rating: n }))}
                style={[styles.chip, styles.stars, { backgroundColor: selected ? T.btnBg : T.inputBg, borderColor: selected ? T.btnBg : T.border }]}>
                {[1, 2, 3, 4, 5].map(i => (
                  <Ionicons key={i} name={i <= n ? 'star' : 'star-outline'} size={14}
                    color={selected ? T.btnText : i <= n ? '#C99A36' : T.sub} />
                ))}
              </Pressable>
            );
          })}
        </View>
        <Text style={[styles.label, { color: T.text }]}>價格區間（NT$）</Text>
        <View style={styles.priceRow}>
          <TextInput accessibilityLabel="最低價格" value={draft.minPrice}
            placeholder="最低價格" placeholderTextColor={T.sub} keyboardType="decimal-pad"
            onChangeText={v => setDraft(d => ({ ...d, minPrice: v }))}
            style={[styles.input, { color: T.text, backgroundColor: T.inputBg, borderColor: T.border }]} />
          <Text style={{ color: T.sub }}>—</Text>
          <TextInput accessibilityLabel="最高價格" value={draft.maxPrice}
            placeholder="最高價格" placeholderTextColor={T.sub} keyboardType="decimal-pad"
            onChangeText={v => setDraft(d => ({ ...d, maxPrice: v }))}
            style={[styles.input, { color: T.text, backgroundColor: T.inputBg, borderColor: T.border }]} />
        </View>
        <Text style={{ color: T.sub, fontSize: 12, marginTop: 6 }}>留空表示不限</Text>
        {!!error && <Text accessibilityRole="alert" style={{ color: T.heart, fontSize: 13, marginTop: 6 }}>{error}</Text>}
        <View style={[styles.divider, { backgroundColor: T.border }]} />
        <Text style={[styles.label, { color: T.text }]}>貼文排序</Text>
        <View style={styles.chips}>
          {communitySortOptions.map(opt => chip(opt.label, draft.sort === opt.value, () => setDraft(d => ({ ...d, sort: opt.value })), opt.value))}
        </View>
      </ScrollView>
      <View style={[styles.footer, { borderTopColor: T.border }]}>
        <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setDraft(emptyCommunityFilters()); }}
          style={[styles.action, { flex: 1, borderColor: T.border, backgroundColor: T.inputBg }]}>
          <Text style={[styles.actionText, { color: T.text }]}>重設</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!error }} disabled={!!error}
          onPress={() => { onApply(draft); close(); }}
          style={[styles.action, { flex: 2, borderColor: T.btnBg, backgroundColor: T.btnBg, opacity: error ? 0.5 : 1 }]}>
          <Text style={[styles.actionText, { color: T.btnText }]}>套用篩選（{count} 則）</Text>
        </Pressable>
      </View>
    </SheetModal>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1, marginTop: 4 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 12, marginBottom: 9 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9, minHeight: 36, justifyContent: 'center' },
  stars: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  divider: { height: StyleSheet.hairlineWidth, marginTop: 16 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  footer: { flexDirection: 'row', gap: 10, marginTop: 16, paddingTop: 12, marginBottom: 4, borderTopWidth: StyleSheet.hairlineWidth },
  action: { borderWidth: 1, borderRadius: 10, paddingVertical: 12, alignItems: 'center' },
  actionText: { fontSize: 14, fontWeight: '600' },
});
