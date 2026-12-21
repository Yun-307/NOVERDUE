import React, { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { APP_THEMES, AppTheme, Product, ThemeMode } from '../theme';

type AppProduct = Product & { useCount?: number };

type AuthState = {
  logged: boolean;
  isReg: boolean;
  name: string;
  email: string;
  pass: string;
  api: string;
  showApi: boolean;
};

type Props = {
  showWifiSettings: boolean;
  wifiForm: { ssid: string; password: string };
  setWifiForm: React.Dispatch<React.SetStateAction<{ ssid: string; password: string }>>;
  wifiUpdating: boolean;
  wifiStatusText: string;
  onUpdateBoxWifi: () => void;
  auth: AuthState;
  setAuth: React.Dispatch<React.SetStateAction<AuthState>>;
  onLogin: (provider?: string) => void;
  googleDisabled?: boolean;
  onGoogleLogin?: () => void;
  onSyncBackend: (path: '/api/sync' | '/api/test-notify') => void;
  onShowOnboarding: () => void;
  products: AppProduct[];
  usageLogs: Record<string, string[]>;
  collections: string[];
  categories: string[];
  finishedCount: number;
  unlockedCount: number;
  lv: number;
  lvTitle: string;
  themeMode?: ThemeMode;
  T?: AppTheme;
  onChangeTheme?: (mode: ThemeMode) => void;
};

export const ProfileScreen: React.FC<Props> = ({
  showWifiSettings,
  wifiForm,
  setWifiForm,
  wifiUpdating,
  wifiStatusText,
  onUpdateBoxWifi,
  auth,
  setAuth,
  onLogin,
  googleDisabled,
  onGoogleLogin,
  onSyncBackend,
  onShowOnboarding,
  products,
  usageLogs,
  collections,
  categories,
  finishedCount,
  unlockedCount,
  lv,
  lvTitle,
  themeMode = 'warm',
  T = APP_THEMES.warm,
  onChangeTheme,
}) => {
  const [showWifiPass, setShowWifiPass] = useState(false);

  return (
    <View style={[s.pageWrap, s.profileCanvas, { backgroundColor: T.bg }]}>
      <View style={[s.profileCard, { backgroundColor: T.surface, borderColor: T.border }]}>
        <View style={[s.profileAvatar, { borderColor: T.border, backgroundColor: T.inputBg }]}>
          <Ionicons name={auth.logged ? 'person' : 'person-outline'} size={42} color={T.text} />
        </View>
        <Text style={[s.profileHeading, { color: T.text }]}>
          {auth.logged ? (auth.name || auth.email || '我的帳號') : '登入帳號，解鎖你的專屬小兔'}
        </Text>
        {auth.logged ? (
          <>
            <Text style={[s.profileHint, { color: T.sub }]}>{auth.email} · Lv.{lv} {lvTitle}</Text>
            <View style={s.profileStats}>
              {([[products.length, '單品'], [finishedCount, '空瓶'], [unlockedCount, '徽章']] as [number, string][]).map(([n, label]) => (
                <View key={label} style={{ alignItems: 'center', flex: 1 }}>
                  <Text style={[s.statNum, { color: T.text }]}>{n}</Text>
                  <Text style={[s.sub, { color: T.sub }]}>{label}</Text>
                </View>
              ))}
            </View>
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={onGoogleLogin}
              disabled={googleDisabled || !onGoogleLogin}
              style={[s.profileGoogleBtn, { backgroundColor: T.inputBg, borderColor: T.border }, (googleDisabled || !onGoogleLogin) && { opacity: 0.55 }]}
            >
              <Ionicons name="logo-google" size={24} color="#DB4437" />
              <Text style={[s.profileGoogleText, { color: T.text }]}>使用 Google 帳號登入</Text>
            </Pressable>
            <View style={s.profileDivider}>
              <View style={[s.profileDividerLine, { backgroundColor: T.border }]} />
              <Text style={[s.sub, { color: T.sub }]}>或使用信箱登入</Text>
              <View style={[s.profileDividerLine, { backgroundColor: T.border }]} />
            </View>
            {auth.isReg && (
              <TextInput value={auth.name} onChangeText={(v) => setAuth((a) => ({ ...a, name: v }))}
                placeholder="顯示暱稱" placeholderTextColor={T.sub}
                style={[s.input, s.profileInput, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]} />
            )}
            <TextInput value={auth.email} onChangeText={(v) => setAuth((a) => ({ ...a, email: v }))}
              placeholder="輸入電子信箱 (Email)" placeholderTextColor={T.sub}
              keyboardType="email-address" autoCapitalize="none" autoComplete="email"
              style={[s.input, s.profileInput, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]} />
            <TextInput value={auth.pass} onChangeText={(v) => setAuth((a) => ({ ...a, pass: v }))}
              placeholder="輸入密碼 (至少 4 碼)" placeholderTextColor={T.sub}
              secureTextEntry autoCapitalize="none"
              style={[s.input, s.profileInput, { backgroundColor: T.inputBg, color: T.text, borderColor: T.border }]} />
            <Pressable onPress={() => onLogin()} style={[s.primaryBtn, s.profileLoginBtn, { backgroundColor: T.btnBg }]}>
              <Text style={[s.primaryBtnTxt, { color: T.btnText }]}>{auth.isReg ? '註冊並登入帳號' : '登入／註冊帳號'}</Text>
            </Pressable>
            <Pressable onPress={() => setAuth((a) => ({ ...a, isReg: !a.isReg }))} style={{ paddingVertical: 12, alignItems: 'center' }}>
              <Text style={[s.sub, { color: T.link }]}>{auth.isReg ? '已經有帳號了？立即登入' : '還沒有帳號嗎？註冊新帳號'}</Text>
            </Pressable>
          </>
        )}
      </View>
      {showWifiSettings && (
        <View style={[s.wifiWrap, { backgroundColor: T.surface, borderColor: T.border }]}>
      {/* ================= 智慧收納盒 Wi-Fi 獨立設定區 ================= */}

      <View style={[s.section, s.wifiCard, { backgroundColor: T.surface, borderColor: T.border }]}>
        <View style={[s.row, { marginBottom: 8 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="wifi" size={18} color={T.text} />
            <Text style={[s.secTitle, { color: T.text }]}>智慧收納盒 Wi-Fi</Text>
          </View>
          <Text style={[s.metaTag, { color: T.sub }]}>遠端換網</Text>
        </View>
        <Text style={[s.sub, { color: T.sub, marginBottom: 12, lineHeight: 19 }]}>
          {wifiStatusText}
          {'\n'}※ ESP32 僅支援 2.4GHz Wi-Fi（手機熱點請開啟相容性）
        </Text>

        <TextInput
          value={wifiForm.ssid}
          onChangeText={(v) => setWifiForm((f) => ({ ...f, ssid: v }))}
          placeholder="Wi-Fi 名稱 (SSID)"
          placeholderTextColor={T.sub}
          autoCapitalize="none"
          style={[s.input, { marginBottom: 8, backgroundColor: T.inputBg, color: T.text }]}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <TextInput
            value={wifiForm.password}
            onChangeText={(v) => setWifiForm((f) => ({ ...f, password: v }))}
            placeholder="Wi-Fi 密碼（無密碼可留空）"
            placeholderTextColor={T.sub}
            secureTextEntry={!showWifiPass}
            autoCapitalize="none"
            style={[s.input, { flex: 1, backgroundColor: T.inputBg, color: T.text }]}
          />
          <Pressable
            onPress={() => setShowWifiPass((v) => !v)}
            style={[s.eyeBtn, { backgroundColor: T.inputBg }]}
          >
            <Ionicons
              name={showWifiPass ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={T.text}
            />
          </Pressable>
        </View>

        <Pressable
          onPress={onUpdateBoxWifi}
          disabled={wifiUpdating}
          style={[s.primaryBtn, { backgroundColor: T.btnBg }, wifiUpdating && { opacity: 0.6 }]}
        >
          <Text style={[s.primaryBtnTxt, { color: T.btnText }]}>
            {wifiUpdating ? '傳送中...' : '更新收納盒網路'}
          </Text>
        </Pressable>
      </View>
        </View>
      )}
      <View style={[s.profileCard, s.profileSettingsCard, { backgroundColor: T.surface, borderColor: T.border }]}>
        <View style={s.profileSettingRow}>
          <Text style={[s.profileSettingTitle, { color: T.text }]}>外觀主題</Text>
          <View style={[s.themeSegment, { backgroundColor: T.inputBg }]}>
            {(['warm', 'dark'] as ThemeMode[]).map((mode) => (
              <Pressable key={mode} onPress={() => onChangeTheme?.(mode)}
                style={[s.themeBtn, themeMode === mode && { backgroundColor: T.btnBg }]}>
                <Text style={[s.themeBtnTxt, { color: themeMode === mode ? T.btnText : T.sub }]}>
                  {mode === 'warm' ? '暖黃' : '黑色'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={[s.profileSettingSeparator, { backgroundColor: T.border }]} />
        <Pressable style={s.profileSettingRow} onPress={onShowOnboarding}>
          <View style={{ flex: 1 }}>
            <Text style={[s.profileSettingTitle, { color: T.text }]}>帳號設定／通知設定</Text>
            <Text style={[s.sub, { color: T.sub, marginTop: 7 }]}>查看效期提醒與新手引導說明</Text>
          </View>
          <Ionicons name="chevron-forward" size={24} color={T.sub} />
        </Pressable>
      </View>
      {auth.logged && (
        <View style={[s.profileCard, s.profileSettingsCard, { backgroundColor: T.surface, borderColor: T.border }]}>
          <View style={{ paddingHorizontal: 16 }}>
            {(
              [
                ['立即同步化妝櫃至雲端', () => onSyncBackend('/api/sync')],
                ['發送 30 天到期提醒測試信', () => onSyncBackend('/api/test-notify')],
                [
                  '匯出備份 JSON',
                  () =>
                    Share.share({
                      message: JSON.stringify({
                        email: auth.email,
                        products,
                        usageLogs,
                        collections,
                        categories,
                      }),
                    }),
                ],
                ['重新觀看新手引導', onShowOnboarding],
                [
                  `設定後端伺服器 IP（目前 ${auth.api}）`,
                  () => setAuth((a) => ({ ...a, showApi: !a.showApi })),
                ],
              ] as [string, () => void][]
            ).map(([label, action], i) => (
              <Pressable
                key={label}
                style={[s.aiRow, { borderBottomColor: T.border }]}
                onPress={action}
              >
                <Text style={[i === 4 ? s.sub : s.txt, { flex: 1, color: i === 4 ? T.sub : T.text }]}>
                  {label}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={T.sub} />
              </Pressable>
            ))}
            {auth.showApi && (
              <TextInput
                value={auth.api}
                onChangeText={(v) => setAuth((a) => ({ ...a, api: v }))}
                placeholder="https://noverdue-api.onrender.com"
                placeholderTextColor={T.sub}
                autoCapitalize="none"
                style={[s.input, { marginTop: 10, backgroundColor: T.inputBg, color: T.text }]}
              />
            )}
            <Pressable
              style={[s.aiRow, { borderBottomWidth: 0 }]}
              onPress={() => setAuth((a) => ({ ...a, logged: false }))}
            >
              <Text style={[s.logoutTxt, { color: T.heart }]}>登出帳號</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
};

const s = StyleSheet.create({
  profileCanvas: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 22 },
  profileCard: { borderRadius: 22, borderWidth: 1, paddingHorizontal: 20, paddingVertical: 25, marginBottom: 18 },
  profileAvatar: { width: 92, height: 92, borderRadius: 46, borderWidth: 1, alignSelf: 'center', alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  profileHeading: { fontSize: 19, fontWeight: '700', textAlign: 'center', marginBottom: 20 },
  profileHint: { fontSize: 13, textAlign: 'center', marginBottom: 14 },
  profileStats: { flexDirection: 'row', marginBottom: 8 },
  profileGoogleBtn: { minHeight: 58, borderRadius: 15, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12, marginBottom: 22 },
  profileGoogleText: { fontSize: 17, fontWeight: '700' },
  profileDivider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  profileDividerLine: { flex: 1, height: 1 },
  profileInput: { borderWidth: 1, borderRadius: 14, minHeight: 58, marginBottom: 12 },
  profileLoginBtn: { minHeight: 58, borderRadius: 14, justifyContent: 'center', marginTop: 8 },
  profileSettingsCard: { paddingVertical: 16 },
  profileSettingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 65, gap: 8 },
  profileSettingTitle: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  profileSettingSeparator: { height: 1, marginVertical: 12 },
  wifiWrap: { borderRadius: 18, borderWidth: 1, marginBottom: 18, overflow: 'hidden' },
  wifiCard: { borderBottomWidth: 0 },

  pageWrap: {
    marginHorizontal: -16,
    minHeight: 600,
  },
  section: {
    paddingHorizontal: 16,
    paddingVertical: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secTitle: { fontSize: 16, fontWeight: '600', letterSpacing: 0.3 },
  title: { fontSize: 15, fontWeight: '600' },
  txt: { fontSize: 15, fontWeight: '400' },
  sub: { fontSize: 13, fontWeight: '400' },
  metaTag: { fontSize: 12, fontWeight: '500' },
  themeSegment: {
    flexDirection: 'row',
    width: 146,
    maxWidth: '55%',
    flexShrink: 0,
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 2,
    minWidth: 0,
    borderRadius: 8,
  },
  themeBtnTxt: { fontSize: 14, fontWeight: '600' },
  input: {
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    fontWeight: '400',
  },
  eyeBtn: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnTxt: { fontSize: 15, fontWeight: '600' },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  outlineBtnTxt: { fontSize: 14, fontWeight: '600' },
  logoTxt: { fontSize: 22, fontWeight: '800', letterSpacing: 2 },
  onboardLink: {
    marginTop: 16,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarTxt: { fontSize: 20, fontWeight: '700' },
  statNum: { fontSize: 20, fontWeight: '700' },
  aiRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  logoutTxt: { fontSize: 15, fontWeight: '600' },
});