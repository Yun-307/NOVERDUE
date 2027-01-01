import React, { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { getEffectiveExpiry } from '../src/productExpiry';
import { getCategoryStats } from '../src/categoryStats';
import { APP_THEMES, AppTheme, getTodayStr, HEISEI, Product, ThemeMode, TONE_BG } from '../theme';
import { OraclePaperModal } from '../components/HeiseiUI';
import EggBadgeButton from '../components/EggBadgeButton';

type AppProduct = Product & { useCount?: number };

import { BADGE_GROUPS, type BadgeGroupId, type BadgeItem } from '../src/badgeCatalog';
import { BADGE_IMAGES } from '../src/badgeImages';

type Props = {
  subStat: 'badges' | 'charts';
  badges: BadgeItem[];
  products: AppProduct[];
  using: AppProduct[];
  finished: AppProduct[];
  usageLogs: Record<string, string[]>;
  onOpenProductDetail: (id: string) => void;
  themeMode?: ThemeMode;
  T?: AppTheme;
};

export const StatsScreen: React.FC<Props> = ({
  subStat,
  badges,
  products,
  using,
  finished,
  usageLogs,
  onOpenProductDetail,
  T = APP_THEMES.warm,
}) => {
  const [selectedBadgeId, setSelectedBadgeId] = useState<string | null>(null);
  const [badgeGroup, setBadgeGroup] = useState<BadgeGroupId | 'all'>('all');
  const selectedBadge = badges.find(b => b.id === selectedBadgeId) ?? null;
  const unlockedCount = badges.filter(b => b.isUnlocked).length;
  const visibleGroups = BADGE_GROUPS.filter(g => badgeGroup === 'all' || g.id === badgeGroup);


  const statsData = useMemo(() => {
    const totalUses = products.reduce((sum, p) => sum + (p.useCount || 0), 0);

    const timestamps = products
      .map((p) => (p.createdAt ? new Date(p.createdAt).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));
    const earliestTs = timestamps.length ? Math.min(...timestamps) : Date.now();
    const recordDays = Math.max(1, Math.floor((Date.now() - earliestTs) / 86400000) + 1);
    const estMonthlyUses = Math.round((totalUses / recordDays) * 30);

    const currentMonthPrefix = getTodayStr().slice(0, 7);
    const cutoff30 = new Date();
    cutoff30.setDate(cutoff30.getDate() - 29);
    const cutoff30Str = `${cutoff30.getFullYear()}-${String(cutoff30.getMonth() + 1).padStart(2, '0')}-${String(cutoff30.getDate()).padStart(2, '0')}`;

    let monthUses = 0;
    let last30Uses = 0;
    const usedIdsThisMonth = new Set<string>();

    Object.entries(usageLogs).forEach(([dateKey, ids]) => {
      if (!Array.isArray(ids)) return;
      if (dateKey.startsWith(currentMonthPrefix)) {
        monthUses += ids.length;
        ids.forEach((id) => usedIdsThisMonth.add(id));
      }
      if (dateKey >= cutoff30Str) last30Uses += ids.length;
    });

    const usingIds = new Set(using.map((p) => p.id));
    const activeUsedThisMonth = Array.from(usedIdsThisMonth).filter((id) => usingIds.has(id)).length;
    const monthlyUsageRate = using.length ? Math.round((activeUsedThisMonth / using.length) * 100) : 0;

    const top3 = [...products]
      .filter((p) => (p.useCount || 0) > 0)
      .sort((a, b) => (b.useCount || 0) - (a.useCount || 0))
      .slice(0, 3);

    const coldItems = using.filter((p) => (p.useCount || 0) === 0);

    const categoryStats = getCategoryStats(products);

    const emptyRate = products.length ? Math.round((finished.length / products.length) * 100) : 0;

    return {
      totalUses,
      recordDays,
      estMonthlyUses,
      monthUses,
      last30Uses,
      monthlyUsageRate,
      activeUsedThisMonth,
      top3,
      coldItems,
      categoryStats,
      emptyRate,
    };
  }, [products, using, finished, usageLogs]);

  return (
    <View style={[s.pageWrap, { backgroundColor: T.bg }]}>
      {subStat === 'badges' ? (
        <View>
          <View style={[s.section, { borderBottomColor: T.border }]}>
            <View style={s.row}>
              <Text style={[s.secTitle, { color: T.text }]}>徽章收藏</Text>
              <Text style={[s.sub, { color: T.sub }]}>已解鎖 {unlockedCount} / {badges.length}</Text>
            </View>
            <View style={[s.barTrack, { backgroundColor: T.inputBg, height: 8, marginTop: 12 }]}>
              <View style={[s.barFill, { backgroundColor: T.btnBg, width: `${badges.length ? Math.round(unlockedCount / badges.length * 100) : 0}%` }]} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.badgeFilters}>
              {([{ id: 'all', name: '全部' }, ...BADGE_GROUPS] as const).map(g => (
                <Pressable
                  key={g.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: badgeGroup === g.id }}
                  onPress={() => setBadgeGroup(g.id)}
                  style={[s.badgeFilter, { backgroundColor: badgeGroup === g.id ? T.btnBg : T.inputBg }]}
                >
                  <Text style={[s.pillTxt, { color: badgeGroup === g.id ? T.btnText : T.text }]}>{g.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
          {visibleGroups.map(group => {
            const groupBadges = badges.filter(b => b.group === group.id);
            return (
              <View key={group.id} style={[s.badgeSection, { borderBottomColor: T.border }]}>
                <View style={[s.row, { paddingHorizontal: 16 }]}>
                  <Text style={[s.secTitle, { color: T.text }]}>{group.name}</Text>
                  <Text style={[s.sub, { color: T.sub }]}>{groupBadges.filter(b => b.isUnlocked).length} / {groupBadges.length}</Text>
                </View>
                <View style={s.badgeGrid}>
                  {groupBadges.map(b => (
                    <Pressable
                      key={b.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${b.name}，${b.isUnlocked ? '已解鎖' : `進度 ${b.value} / ${b.target}`}`}
                      onPress={() => setSelectedBadgeId(b.id)}
                      style={({ pressed }) => [s.badgeSlot, pressed && { opacity: 0.7 }]}
                    >
                      {b.isUnlocked ? (
                        <Image source={BADGE_IMAGES[b.image]} style={s.catBadgeImg} resizeMode="contain" />
                      ) : (
                        <View pointerEvents="none">
                          <EggBadgeButton size={80} isOpen={false} dim accentColor={TONE_BG[b.tone] || T.surface} />
                        </View>
                      )}
                      <Text style={[s.pillTxt, { marginTop: 6, color: T.text, textAlign: 'center' }]}>{b.name}</Text>
                      <Text style={[s.badgeProgress, { color: T.sub }]}>{b.isUnlocked ? '已解鎖' : `${Math.min(b.value, b.target)} / ${b.target}`}</Text>
                      <View style={[s.barTrack, { width: '72%', height: 4, marginTop: 5, backgroundColor: T.inputBg }]}>
                        <View style={[s.barFill, { width: `${b.progress}%`, backgroundColor: b.isUnlocked ? '#79AE82' : T.btnBg }]} />
                      </View>
                    </Pressable>
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      ) : (
        <>
          {/* 1. 本月使用品率 */}
          <View style={[s.section, { borderBottomColor: T.border }]}>
            <View style={s.row}>
              <Text style={[s.secTitle, { color: T.text }]}>本月使用品率</Text>
              <Text style={[s.sub, { color: T.sub }]}>近 30 天 {statsData.last30Uses} 次</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 8 }}>
              <Text style={[s.heroNum, { color: T.text }]}>{statsData.monthlyUsageRate}</Text>
              <Text style={[s.heroUnit, { color: T.text }]}>%</Text>
              <Text style={[s.sub, { marginLeft: 6, color: T.sub }]}>
                ({statsData.activeUsedThisMonth} / {using.length} 件使用中)
              </Text>
            </View>
            <View style={[s.barTrack, { backgroundColor: T.inputBg, height: 6, marginTop: 12 }]}>
              <View style={[s.barFill, { width: `${statsData.monthlyUsageRate}%`, backgroundColor: T.btnBg }]} />
            </View>

            <View style={s.heroMetaRow}>
              <View style={s.heroMetaItem}>
                <Text style={[s.heroMetaVal, { color: T.text }]}>{statsData.monthUses}</Text>
                <Text style={[s.heroMetaLbl, { color: T.sub }]}>本月拿取</Text>
              </View>
              <View style={[s.heroMetaSep, { backgroundColor: T.border }]} />
              <View style={s.heroMetaItem}>
                <Text style={[s.heroMetaVal, { color: T.text }]}>~{statsData.estMonthlyUses}</Text>
                <Text style={[s.heroMetaLbl, { color: T.sub }]}>預估月頻率</Text>
              </View>
              <View style={[s.heroMetaSep, { backgroundColor: T.border }]} />
              <View style={s.heroMetaItem}>
                <Text style={[s.heroMetaVal, { color: T.text }]}>{statsData.emptyRate}%</Text>
                <Text style={[s.heroMetaLbl, { color: T.sub }]}>空瓶率</Text>
              </View>
            </View>
          </View>

          {/* 2. 愛用品排行 Top 3 */}
          <View style={[s.section, { borderBottomColor: T.border }]}>
            <View style={[s.row, { marginBottom: 10 }]}>
              <Text style={[s.secTitle, { color: T.text }]}>愛用品排行 Top 3</Text>
              <Text style={[s.sub, { color: T.sub }]}>累計 {statsData.totalUses} 次</Text>
            </View>
            {statsData.top3.length ? (
              statsData.top3.map((p, idx) => {
                const maxUse = statsData.top3[0]?.useCount || 1;
                const ratio = Math.max(10, Math.round(((p.useCount || 0) / maxUse) * 100));
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => onOpenProductDetail(p.id)}
                    style={[
                      s.rankRow,
                      { borderBottomColor: T.border },
                      idx === statsData.top3.length - 1 && { borderBottomWidth: 0, paddingBottom: 0 },
                    ]}
                  >
                    <Text style={[s.rankNum, { color: T.sub }]}>{idx + 1}</Text>
                    <View style={[s.rankThumb, { backgroundColor: T.surface }]}>
                      {p.photo ? (
                        <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                      ) : (
                        <Text style={[s.sub, { color: T.sub }]}>{p.brand.slice(0, 2).toUpperCase() || 'HR'}</Text>
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={s.row}>
                        <Text style={[s.title, { flex: 1, marginRight: 8, color: T.text }]} numberOfLines={1}>
                          {p.brand} {p.name}
                        </Text>
                        <Text style={[s.rankUseTxt, { color: T.text }]}>{p.useCount || 0} 次</Text>
                      </View>
                      <View style={[s.barTrack, { height: 4, marginTop: 6, backgroundColor: T.inputBg }]}>
                        <View style={[s.barFill, { width: `${ratio}%`, backgroundColor: T.btnBg }]} />
                      </View>
                    </View>
                  </Pressable>
                );
              })
            ) : (
              <Text style={[s.muted, { color: T.sub, textAlign: 'center', paddingVertical: 12 }]}>
                尚未有拿取紀錄
              </Text>
            )}
          </View>

          {/* 3. 品類組成 */}
          <View style={[s.section, { borderBottomColor: T.border }]}>
            <View style={[s.row, { marginBottom: 12 }]}>
              <Text style={[s.secTitle, { color: T.text }]}>化妝櫃品類組成</Text>
              <Text style={[s.sub, { color: T.sub }]}>共 {products.length} 件</Text>
            </View>
            {statsData.categoryStats.length ? (
              <>
                <View style={[s.stackedBar, { backgroundColor: T.inputBg }]}>
                  {statsData.categoryStats.map((item) => (
                    <View
                      key={item.name}
                      style={{
                        flex: item.count,
                        backgroundColor: item.color,
                      }}
                    />
                  ))}
                </View>
                <View style={s.legendGrid}>
                  {statsData.categoryStats.map((item) => (
                    <View key={item.name} style={s.legendItem}>
                      <View style={[s.legendDot, { backgroundColor: item.color }]} />
                      <Text style={[s.txt, { flex: 1, color: T.text }]} numberOfLines={1}>{item.name}</Text>
                      <Text style={[s.sub, { color: T.sub }]}>{item.count} ({item.pct}%)</Text>
                    </View>
                  ))}
                </View>
              </>
            ) : (
              <Text style={[s.muted, { color: T.sub, textAlign: 'center', paddingVertical: 10 }]}>
                新增商品後即可查看各品類佔比
              </Text>
            )}
          </View>

          {/* 4. 冷宮警示 */}
          <View style={[s.section, { borderBottomColor: T.border }]}>
            <View style={[s.row, { marginBottom: 12 }]}>
              <Text style={[s.secTitle, { color: T.text }]}>冷宮警示</Text>
              <Text style={[s.sub, { color: statsData.coldItems.length > 0 ? T.heart : T.sub }]}>
                {statsData.coldItems.length} 件尚未使用
              </Text>
            </View>
            {statsData.coldItems.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {statsData.coldItems.map((p) => (
                  <Pressable key={p.id} onPress={() => onOpenProductDetail(p.id)} style={s.coldCard}>
                    <View style={[s.coldImgBox, { backgroundColor: T.surface, borderColor: T.border }]}>
                      {p.photo ? (
                        <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                      ) : (
                        <Text style={[s.title, { color: T.text }]}>{p.brand.slice(0, 2).toUpperCase() || 'HR'}</Text>
                      )}
                    </View>
                    <Text style={[s.sub, { color: T.sub }]} numberOfLines={1}>{p.brand}</Text>
                    <Text style={[s.title, { marginTop: 2, color: T.text }]} numberOfLines={1}>{p.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text style={[s.muted, { color: T.sub, textAlign: 'center', paddingVertical: 6 }]}>
                所有使用中的單品都有被好好寵幸
              </Text>
            )}
          </View>

          {/* 5. 已空瓶使用紀錄 */}
          <View style={s.section}>
            <Text style={[s.secTitle, { color: T.text, marginBottom: 8 }]}>已空瓶使用紀錄</Text>
            {finished.length ? (
              finished.map((p) => (
                <Pressable
                  key={p.id}
                  onPress={() => onOpenProductDetail(p.id)}
                  style={[s.finishedRow, { borderBottomColor: T.border }]}
                >
                  <View style={[s.photoFrame, { backgroundColor: T.surface }]}>
                    {p.photo ? (
                      <Image source={{ uri: p.photo }} style={{ width: '100%', height: '100%' }} />
                    ) : (
                      <Text style={[s.title, { color: T.text }]}>{p.brand.slice(0, 2).toUpperCase() || 'HR'}</Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.sub, { color: T.sub }]}>{p.brand} · {p.zone}</Text>
                    <Text style={[s.title, { color: T.text }]} numberOfLines={1}>{p.name}</Text>
                    <Text style={[s.sub, { color: T.sub }]}>{p.category} · 已用 {p.useCount || 0} 次</Text>
                  </View>
                  <Text style={[s.sub, { color: T.sub }]}>
                    {getEffectiveExpiry(p) || '效期未記錄'}
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text style={[s.muted, { color: T.sub }]}>尚未有空瓶紀錄</Text>
            )}
          </View>
        </>
      )}

      {/* 成就徽章彈窗 */}
      {selectedBadge && (
        <OraclePaperModal
          visible={!!selectedBadge}
          onClose={() => setSelectedBadgeId(null)}
          sub="NOVERDUE BADGE ORACLE"
          title={selectedBadge.isUnlocked ? '已解鎖' : '挑戰中'}
          tag={
            selectedBadge.isUnlocked
              ? 'UNLOCKED 達成成就'
              : `進度 ${Math.min(selectedBadge.value, selectedBadge.target)} / ${selectedBadge.target}`
          }
          tagTone={selectedBadge.isUnlocked ? 'green' : 'blue'}
        >
          <View style={{ alignItems: 'center', marginVertical: 10 }}>
            {selectedBadge.isUnlocked && BADGE_IMAGES[selectedBadge.image] ? (
              <Image
                source={BADGE_IMAGES[selectedBadge.image]}
                style={s.catBadgeImgLarge}
                resizeMode="contain"
              />
            ) : (
              <EggBadgeButton
                size={140}
                isOpen={false}
                dim
                accentColor={TONE_BG[selectedBadge.tone] || '#FFFDF8'}
              />
            )}
          </View>
          <View style={s.poemBox}>
            <Text style={s.poemTitle}>{selectedBadge.name}</Text>
            <Text style={s.poemTxt}>達成條件：{selectedBadge.desc}</Text>
            <View style={[s.barTrack, { marginTop: 10 }]}>
              <View
                style={[
                  s.barFill,
                  {
                    width: `${selectedBadge.progress}%`,
                    backgroundColor: selectedBadge.isUnlocked ? '#9ED670' : '#CBE0E6',
                  },
                ]}
              />
            </View>
          </View>
          <Pressable onPress={() => setSelectedBadgeId(null)} style={s.paperCloseBtn}>
            <Text style={s.paperCloseTxt}>{selectedBadge.isUnlocked ? '收下這份成就' : '繼續努力'}</Text>
          </Pressable>
        </OraclePaperModal>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  pageWrap: { marginHorizontal: -16, minHeight: 560 },
  section: { paddingHorizontal: 16, paddingVertical: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 15, fontWeight: '600' },
  txt: { fontSize: 14, fontWeight: '500' },
  sub: { fontSize: 13, fontWeight: '400' },
  muted: { fontSize: 14, fontWeight: '400' },
  pillTxt: { fontSize: 12, fontWeight: '500' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secTitle: { fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  badgeFilters: { gap: 8, paddingTop: 14 },
  badgeFilter: { borderRadius: 16, paddingVertical: 9, paddingHorizontal: 14 },
  badgeSection: { paddingTop: 18, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  badgeProgress: { fontSize: 11, marginTop: 4 },
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 8, rowGap: 10 },
  badgeSlot: { width: '33.33%', minHeight: 136, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, paddingHorizontal: 3 },
  catBadgeImg: { width: 88, height: 88 },
  catBadgeImgLarge: { width: 140, height: 140 },
  barTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3 },
  heroNum: { fontSize: 42, fontWeight: '700', lineHeight: 48 },
  heroUnit: { fontSize: 18, fontWeight: '600' },
  heroMetaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', marginTop: 18 },
  heroMetaItem: { alignItems: 'center', flex: 1 },
  heroMetaVal: { fontSize: 18, fontWeight: '700' },
  heroMetaLbl: { fontSize: 12, marginTop: 2 },
  heroMetaSep: { width: StyleSheet.hairlineWidth, height: 24 },
  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  rankNum: { width: 18, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  rankThumb: { width: 42, height: 42, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  rankUseTxt: { fontSize: 13, fontWeight: '600' },
  stackedBar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', marginBottom: 14 },
  legendGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  legendItem: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  coldCard: { width: 108, marginRight: 10 },
  coldImgBox: { width: 108, height: 108, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  finishedRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  photoFrame: { width: 52, height: 52, borderRadius: 8, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  poemBox: { backgroundColor: '#F5EFE6', paddingVertical: 16, paddingHorizontal: 16, borderRadius: 14, marginTop: 10, marginBottom: 18 },
  poemTitle: { fontSize: 16, fontWeight: '600', color: HEISEI.colors.text, textAlign: 'center', marginBottom: 6 },
  poemTxt: { fontSize: 14, textAlign: 'center', lineHeight: 22, color: HEISEI.colors.textMuted, fontWeight: '400' },
  paperCloseBtn: { width: '100%', paddingVertical: 14, borderRadius: 14, backgroundColor: HEISEI.colors.ink, alignItems: 'center' },
  paperCloseTxt: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
});