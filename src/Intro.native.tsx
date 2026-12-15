import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import type { Lang } from './i18n';
import { C } from './ui';

/** The intro film is the public page at inventharbor.com/apps/dandan/, opened in its in-app mode (?app=1). */
const PAGE = 'https://inventharbor.com/apps/dandan/';
const SKIP: Record<Lang, string> = { en: 'Skip', 'zh-Hant': '略過', 'zh-Hans': '跳过', es: 'Omitir' };
/** No connection, or a slow one: after this long without the page, go straight to the app. */
const WAIT_MS = 6000;

/** Shown once, the first time the app is opened. Ends when the page's Start button is pressed, on Skip, or when the page cannot load. */
export function Intro({ lang, onDone }: { lang: Lang; onDone: () => void }) {
  const [ready, setReady] = useState(false);
  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  }, [onDone]);

  useEffect(() => {
    if (ready) return;
    const id = setTimeout(finish, WAIT_MS);
    return () => clearTimeout(id);
  }, [ready, finish]);

  return (
    <View style={s.root}>
      <WebView
        source={{ uri: `${PAGE}?app=1&lang=${lang}` }}
        style={s.web}
        onLoad={() => setReady(true)}
        onError={finish}
        onHttpError={finish}
        onMessage={(e) => {
          if (e.nativeEvent.data === 'intro-done') finish();
        }}
        // The page stays on its own address; links out are not followed from inside the app.
        onShouldStartLoadWithRequest={(req) => req.url.startsWith(PAGE) || req.url === 'about:blank'}
        setSupportMultipleWindows={false}
        bounces={false}
      />
      {!ready ? (
        <View style={s.wait} pointerEvents="none">
          <ActivityIndicator color={C.ink} />
        </View>
      ) : null}
      <Pressable accessibilityRole="button" onPress={finish} hitSlop={10} style={s.skip}>
        <Text style={s.skipText}>{SKIP[lang]}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  web: { flex: 1, backgroundColor: C.bg },
  wait: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg },
  skip: { position: 'absolute', top: 10, right: 14, paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, backgroundColor: C.ink },
  skipText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
