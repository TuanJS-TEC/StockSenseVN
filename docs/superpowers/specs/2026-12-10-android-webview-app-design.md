# APK with every web feature (WebView shell) — short design

**Intent.** Android testers should get every feature of https://stocksense.id.vn in the APK now. The native app has only
login, overview and symbol detail; porting ~10 screens would take weeks and double every later change.

**Approaches.**
1. WebView shell of the live site (picked by the owner): all features at once, web fixes reach the app without a new APK.
   Trade-off: web feel, needs network; app stores tend to reject pure web wrappers (fine for a sideloaded APK).
2. Hybrid (native overview/symbol, web for the rest): two sessions (Bearer vs cookie) to bridge, more code.
3. Native port of every screen: weeks of work, two codebases per feature.

**Decided.**
- Root layout (`mobile/src/app/_layout.js`) renders one full-screen `react-native-webview` on `API_URL`
  (`https://stocksense.id.vn` in the `preview` build). Login, registration, everything happen in the web; the web
  session cookie persists in the WebView.
- Native screens stay in the repo but are not routed (kept for a later hybrid); a comment says so.
- Android back button goes back in the web history; at the first page it leaves the app as usual.
- Links to other hosts (news, Telegram, mail) open in the system browser/app, not inside the WebView.
- Load failure shows a Vietnamese message with "Thử lại".
- App version 0.2.0 so testers can tell the builds apart.

**Known gap (accepted for now).** PDF/CSV report downloads use blob links in the web; Android WebView does not save
them. Fixing it needs a web↔app bridge plus file/share modules: later, if testers need it.

**Left to the builder.** Status bar/safe area colours, loading indicator.
