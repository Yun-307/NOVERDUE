import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, Pressable, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Snapshot } from '../src/accountSync';
import * as ImagePicker from 'expo-image-picker';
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
  cloudStatus: string;
  onReloadCloud: () => void;
  onExportPreviousBackup: () => void;
  onLogout: () => void;
  avatarUri: string | null;
  onAvatarChange: (uri: string | null) => void;
  accountBackup: Snapshot;
  onShowOnboarding: () => void;
  products: AppProduct[];
  usageLogs: Record<string, string[]>;
  collections: string[];
  categories: string[];
  finishedCount: number;
  unlockedCount: number;
  lv: number;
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
  googleDisabled,
  onGoogleLogin,
  onSyncBackend,
  cloudStatus, onReloadCloud, onExportPreviousBackup, onLogout, avatarUri, onAvatarChange, accountBackup,
  onShowOnboarding,
  products,
  finishedCount,
  unlockedCount,
  lv,
  themeMode = 'warm',
  T = APP_THEMES.warm,
  onChangeTheme,
}) => {
  const [showWifiPass, setShowWifiPass] = useState(false);
  // Avatar is private account data. It is never sent to the community API
  // or uploaded to a publicly accessible Cloudinary URL.
  const account = auth.logged ? auth.email.trim().toLowerCase() : '';
  const [avatarBusy, setAvatarBusy] = useState(false);
  const operation = useRef(0);
  const currentKey = useRef(account);
  currentKey.current = account;
  useEffect(()=>{setAvatarBusy(false);operation.current++;return ()=>{operation.current++;};},[account]);
  const chooseAvatar = async () => {
    if (!account || avatarBusy) return;
    const key=account, version=++operation.current;
    const isCurrent=()=>currentKey.current===key && version===operation.current;
    setAvatarBusy(true);
    try {
      const permission=await ImagePicker.requestMediaLibraryPermissionsAsync();
      if(!isCurrent()) return;
      if(!permission.granted) return Alert.alert('需要相簿權限','請允許相簿存取。');
      const result=await ImagePicker.launchImageLibraryAsync({allowsEditing:true,aspect:[1,1],quality:0.3,base64:true});
      if(result.canceled || !isCurrent()) return;
      const base64=result.assets?.[0]?.base64;
      if(!base64 || base64.length>1000000) return Alert.alert('無法儲存頭貼','請選擇較小的照片或裁切後重試。');
      onAvatarChange('data:image/jpeg;base64,'+base64);
    } catch {if(isCurrent()) Alert.alert('頭貼更換失敗','請稍後再試。');}
    finally {if(isCurrent()) setAvatarBusy(false);}
  };
  const editAvatar=()=>{
    if(!account) return Alert.alert('請先登入','登入帳號後即可設定個人頭貼。');
    if(avatarBusy) return;
    if(!avatarUri) {void chooseAvatar();return;}
    Alert.alert('個人頭貼','頭貼與帳號同步，不會顯示在匿名社群。',[
      {text:'從相簿更換',onPress:()=>{void chooseAvatar();}},
      {text:'移除頭貼',style:'destructive',onPress:()=>onAvatarChange(null)},
      {text:'取消',style:'cancel'},
    ]);
  };

  return (
    <View style={[s.pageWrap, s.profileCanvas, { backgroundColor: T.bg }]}>
      <View style={[s.profileCard, { backgroundColor: T.surface, borderColor: T.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="設定個人頭貼"
          disabled={avatarBusy} onPress={editAvatar}
          style={[s.profileAvatar, { borderColor: T.border, backgroundColor: T.inputBg }, avatarBusy && { opacity: 0.6 }]}>
          {avatarUri ? <Image source={{ uri: avatarUri }} style={s.avatarImage} /> :
            <Ionicons name={auth.logged ? 'person' : 'person-outline'} size={42} color={T.text} />}
          {auth.logged && <View style={[s.avatarEdit, { backgroundColor: T.surface, borderColor: T.border }]}>
            <Ionicons name="camera-outline" size={15} color={T.text} />
          </View>}
        </Pressable>
        <Text style={[s.profileHeading, { color: T.text }]}>
          {auth.logged ? (auth.name || auth.email || '我的帳號') : '登入你的 NOVERDUE 帳號'}
        </Text>
        {auth.logged ? (
          <>
            <Text style={[s.profileHint, { color: T.sub, marginBottom: 6 }]}>{auth.email}</Text>
            <Text style={[s.levelLabel, { color: T.text }]}>LEVEL {lv}</Text>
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
            <Text style={[s.profileHint, {color:T.sub,marginTop:10}]}>帳號資料僅透過 Google 身分驗證同步。</Text>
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
            <Text style={[s.sub,{color:T.sub, paddingVertical:12}]}>{cloudStatus}</Text>
            {(
              [
                ['立即同步帳號資料', () => onSyncBackend('/api/sync')],
                ['重新讀取雲端（先備份本機）', onReloadCloud],
                ['匯出上次本機舊版本備份',onExportPreviousBackup],
                ['發送 30 天到期提醒測試信', () => onSyncBackend('/api/test-notify')],
                ['匯出備份 JSON', () => Alert.alert('匯出私人備份','包含商品、心得、拿取紀錄、徽章及頭貼。請勿公開分享。',[
                  {text:'取消',style:'cancel'},
                  {text:'匯出',onPress:()=>{void Share.share({message:JSON.stringify({email:auth.email,...accountBackup})});}}
                ])],
                ['重新觀看新手引導', onShowOnboarding],
              ] as [string, () => void][]
            ).map(([label, action]) => (
              <Pressable
                key={label}
                style={[s.aiRow, { borderBottomColor: T.border }]}
                onPress={action}
              >
                <Text style={[s.txt, { flex: 1, color: T.text }]}>
                  {label}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={T.sub} />
              </Pressable>
            ))}
            <Pressable
              style={[s.aiRow, { borderBottomWidth: 0 }]}
              onPress={onLogout}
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
  avatarImage: { width: '100%', height: '100%', borderRadius: 46 },
  avatarEdit: { position: 'absolute', bottom: 0, right: 0, width: 29, height: 29, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  levelLabel: { fontSize: 16, fontWeight: '700', textAlign: 'center', marginBottom: 18 },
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