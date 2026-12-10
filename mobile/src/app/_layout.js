import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { API_URL } from '../api/config';
import { Button } from '../ui/components';
import { useTheme } from '../ui/theme';

// The app shows the live web app (every feature, one login) in a WebView: docs/superpowers/specs/2026-12-10-android-webview-app-design.md.
// The native screens in this folder are kept for a later hybrid app but are not routed while this layout renders no <Stack>.
const ORIGIN = new URL(API_URL).origin;

export default function RootLayout() {
  const { c, dark } = useTheme();
  const web = useRef(null);
  const canGoBack = useRef(false);
  const [failed, setFailed] = useState(false);

  // Android back button: back in the web history first, leave the app only from the first page.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      web.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  // Other sites (news, Telegram, mail) open outside the app.
  const allow = (req) => {
    if (!req.isTopFrame || req.url.startsWith(ORIGIN) || /^(about|blob|data):/.test(req.url)) return true;
    Linking.openURL(req.url).catch(() => {});
    return false;
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={dark ? 'light' : 'dark'} />
        {failed ? (
          <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 14 }}>
            <Text style={{ color: c.ink, fontSize: 18, fontWeight: '700' }}>Chưa kết nối được máy chủ</Text>
            <Text style={{ color: c.muted }}>Kiểm tra kết nối mạng rồi thử lại ({ORIGIN}).</Text>
            <Button title="Thử lại" onPress={() => setFailed(false)} />
          </View>
        ) : (
          <WebView
            ref={web}
            source={{ uri: `${ORIGIN}/` }}
            style={{ backgroundColor: c.bg }}
            onNavigationStateChange={(s) => { canGoBack.current = s.canGoBack; }}
            onShouldStartLoadWithRequest={allow}
            setSupportMultipleWindows={false}
            onError={() => setFailed(true)}
            startInLoadingState
            renderLoading={() => <View style={{ flex: 1, justifyContent: 'center', backgroundColor: c.bg }}><ActivityIndicator color={c.accent} /></View>}
            pullToRefreshEnabled
            allowsBackForwardNavigationGestures
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
