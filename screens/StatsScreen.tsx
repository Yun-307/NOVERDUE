import React, { useMemo, useState } from 'react';
import { Image, ImageSourcePropType, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { APP_THEMES, AppTheme, getDaysLeft, getTodayStr, HEISEI, Product, ThemeMode, Tone, TONE_BG } from '../theme';
import { AnimalKind, OraclePaperModal } from '../components/HeiseiUI';
import EggBadgeButton from '../components/EggBadgeButton';

type AppProduct = Product & { useCount?: number };

export type BadgeItem = {
  animal: AnimalKind;
  name: string;
  desc: string;
  value: number;
  target: number;
  tone: Tone;
  isUnlocked: boolean;
  progress: number;
};

const BADGE_IMAGES: Record<string, ImageSourcePropType> = {
  初入美妝: require('../assets/badges/cat1.png'),
  底妝研究員: require('../assets/badges/cat2.png'),
  唇彩控: require('../assets/badges/cat3.png'),
  腮紅收藏家: require('../assets/badges/cat4.png'),
  眼妝玩家: require('../assets/badges/cat5.png'),
  心得編輯: require('../assets/badges/cat6.png'),
  整理達人: require('../assets/badges/cat7.png'),
  美妝典藏家: require('../assets/badges/cat8.png'),
};

const CAT_BAR_COLORS = [
  HEISEI.colors.pink,
  HEISEI.colors.melon,
  HEISEI.colors.yellow,
  HEISEI.colors.lilac,
  HEISEI.colors.sky,
  '#F5B994',
  '#B7C9D3',
];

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
  const [selectedBadge, setSelectedBadge] = useState<BadgeItem | null>(null);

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

    const catCountMap: Record<string, number> = {};
    products.forEach((p) => {
      catCountMap[p.category] = (catCountMap[p.category] || 0) + 1;
    });
    const categoryStats = Object.entries(catCountMap)
      .map(([name, count], idx) => ({
        name,
        count,
        pct: products.length ? Math.round((count / products.length) * 100) : 0,
        color: CAT_BAR_COLORS[idx % CAT_BAR_COLORS.length],
      }))
      .sort((a, b) => b.count - a.count)
      .map((item, idx) => ({ ...item, color: CAT_BAR_COLORS[idx % CAT_BAR_COLORS.length] }));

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
        <View style={s.badgeGrid}>
          {badges.map((b) => {
            const catImg = BADGE_IMAGES[b.name];
            return (
              <Pressable
                key={b.name}
                onPress={() => setSelectedBadge(b)}
                style={({ pressed }) => [s.badgeSlot, pressed && { opacity: 0.7 }]}
              >
                {b.isUnlocked && catImg ? (
                  <Image source={catImg} style={s.catBadgeImg} resizeMode="contain" />
                ) : (
                  <EggBadgeButton
                    size={80}
                    isOpen={false}
                    dim
                    accentColor={TONE_BG[b.tone] || T.surface}
                  />
                )}
                <Text
                  style={[s.pillTxt, { marginTop: 6, color: T.text, opacity: b.isUnlocked ? 1 : 0.45 }]}
                  numberOfLines={1}
                >
                  {b.name}
                </Text>
              </Pressable>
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
                  {statsData.categoryStats.map((item, idx) => (
                    <View
                      key={item.name}
                      style={{
                        flex: item.count,
                        backgroundColor: item.color,
                        marginRight: idx === statsData.categoryStats.length - 1 ? 0 : 2,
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
                  <Text style={[s.sub, { color: getDaysLeft(p.expiry) <= 30 ? T.heart : T.sub }]}>
                    {p.expiry || '無期限'}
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
          onClose={() => setSelectedBadge(null)}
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
            {selectedBadge.isUnlocked && BADGE_IMAGES[selectedBadge.name] ? (
              <Image
                source={BADGE_IMAGES[selectedBadge.name]}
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
          <Pressable onPress={() => setSelectedBadge(null)} style={s.paperCloseBtn}>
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
  badgeGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, paddingTop: 8, rowGap: 10 },
  badgeSlot: { width: '33.33%', minHeight: 96, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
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
  stackedBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', marginBottom: 14 },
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