import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LEGAL } from './src/data';
import { Intro } from './src/Intro';
import { loadStored, saveStored } from './src/storage';
import { LANGS, t, type Lang } from './src/i18n';
import { confirmPayment, hasBackend, ticketStatus } from './src/api';
import { recoverApple } from './src/nativePay';
import { buildStatement, emptyDraft, type Draft } from './src/logic';
import { Info, Calc, Check, Checklist, Defenses, Disclosure, Evidence, Facts, FLOW, Home, Packet, Pay, Result, type ScreenId, type ScreenProps } from './src/screens';
import { Btn, C, Note } from './src/ui';

const STORE_KEY = 'dandan.draft.v1';
/** Set once the first-launch intro has been seen or skipped (iOS and Android only). */
const INTRO_KEY = 'dandan.introSeen.v1';

type Saved = { lang: Lang; screen: ScreenId; draft: Draft };

function parseSaved(raw: string | null | undefined): Saved | null {
  try {
    if (!raw) return null;
    const v = JSON.parse(raw) as Saved;
    return v && v.draft && v.lang && v.screen ? { ...v, draft: { ...emptyDraft(), ...v.draft } } : null;
  } catch {
    return null;
  }
}

/** Web keeps the draft in localStorage (read here, synchronously). Native uses src/storage.native.ts. */
function load(): Saved | null {
  if (Platform.OS !== 'web') return null;
  try {
    return parseSaved(globalThis.localStorage?.getItem(STORE_KEY));
  } catch {
    return null;
  }
}

function save(v: Saved) {
  if (Platform.OS !== 'web') return;
  try {
    globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(v));
  } catch {
    // Storage can be unavailable (private mode, embedded preview). The app still works without it.
  }
}

function guessLang(): Lang {
  const n = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase();
  if (n.startsWith('zh')) return /cn|sg|hans/.test(n) ? 'zh-Hans' : 'zh-Hant';
  if (n.startsWith('es')) return 'es';
  return 'en';
}

const SCREENS: Record<ScreenId, (p: ScreenProps) => React.JSX.Element> = {
  home: Home,
  calc: Calc,
  check: Check,
  result: Result,
  disclosure: Disclosure,
  facts: Facts,
  defenses: Defenses,
  evidence: Evidence,
  pay: Pay,
  packet: Packet,
  list: Checklist,
  info: Info,
};

export default function App() {
  const initial = useRef(load()).current;
  const [lang, setLang] = useState<Lang>(initial?.lang ?? guessLang());
  const [screen, setScreen] = useState<ScreenId>(initial?.screen ?? 'home');
  const [draft, setDraft] = useState<Draft>(initial?.draft ?? emptyDraft());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  // Web reads its saved draft synchronously above. Native storage is asynchronous, so it is read once here,
  // and nothing is written until that read has finished (otherwise an empty draft could overwrite a saved one).
  const [hydrated, setHydrated] = useState(Platform.OS === 'web');
  // First launch on iOS/Android plays the intro once. 'wait' is the moment before storage has answered.
  const [intro, setIntro] = useState<'wait' | 'show' | 'done'>(Platform.OS === 'web' ? 'done' : 'wait');
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Promise.all([loadStored(STORE_KEY), loadStored(INTRO_KEY)]).then(([raw, seen]) => {
      const v = parseSaved(raw);
      if (v) {
        setLang(v.lang);
        setScreen(v.screen);
        setDraft(v.draft);
      }
      setIntro(seen ? 'done' : 'show');
      setHydrated(true);
    });
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    if (Platform.OS === 'web') save({ lang, screen, draft });
    else void saveStored(STORE_KEY, JSON.stringify({ lang, screen, draft }));
  }, [hydrated, lang, screen, draft]);

  // Coming back from Stripe Checkout: ?paid=1&session_id=... (or ?paid=0 when the user backed out).
  const [payNote, setPayNote] = useState<'checking' | 'pending' | null>(null);
  const unlock = () => {
    setDraft((d) => ({ ...d, paid: true, statement: d.statement ?? buildStatement(d) }));
    setScreen('packet');
    setPayNote(null);
  };
  useEffect(() => {
    if (Platform.OS !== 'web' || !hasBackend) return;
    const q = new URLSearchParams(window.location.search);
    const paid = q.get('paid');
    if (paid === null) return;
    const sessionId = q.get('session_id');
    window.history.replaceState(null, '', window.location.pathname);
    if (paid !== '1' || !sessionId || !draft.ticketId) return setScreen('pay');
    setPayNote('checking');
    confirmPayment(draft.ticketId, draft.ticketSecret, sessionId)
      .then((r) => (r.paid ? unlock() : setPayNote('pending')))
      .catch(() => setPayNote('pending'));
    // Runs once on load, with the draft restored from storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // iPhone: an Apple purchase that was paid but not delivered (app closed mid-way) is finished at the next launch.
  useEffect(() => {
    if (!hydrated || Platform.OS === 'web' || !hasBackend || draft.paid || !draft.ticketId) return;
    recoverApple(draft.ticketId, draft.ticketSecret).then((ok) => ok && unlock());
    // Once, after the saved draft has been read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);
  const checkAgain = () => {
    setPayNote('checking');
    ticketStatus(draft.ticketId, draft.ticketSecret)
      .then((r) => (r.paid ? unlock() : setPayNote('pending')))
      .catch(() => setPayNote('pending'));
  };

  const go = (s: ScreenId) => {
    setScreen(s);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const reset = () => {
    setDraft(emptyDraft());
    go('home');
  };

  const step = FLOW.indexOf(screen);
  const Screen = SCREENS[screen];
  // Once the packet exists, Back stops at the packet so a paid draft is not rebuilt by accident.
  const canGoBack = step > 0 && screen !== 'packet';

  if (intro !== 'done') {
    return (
      <SafeAreaView style={s.root}>
        <StatusBar style="dark" />
        {intro === 'show' ? (
          <Intro
            lang={lang}
            onDone={() => {
              setIntro('done');
              void saveStored(INTRO_KEY, '1');
            }}
          />
        ) : null}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="dark" />
      <ScrollView ref={scroll} contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <View style={s.col}>
          <View style={s.header}>
            <Pressable accessibilityRole="link" onPress={() => go('home')} style={s.brand}>
              <View style={s.logo}><Text style={s.logoText}>單</Text></View>
              <View>
                <Text style={s.name}>{t(lang, 'app.name')}</Text>
                <Text style={s.tag}>{t(lang, 'app.tagline')}</Text>
              </View>
            </Pressable>
            {!hasBackend ? <View style={s.badge}><Text style={s.badgeText}>{t(lang, 'common.preview')}</Text></View> : null}
          </View>
          <View style={s.langs} accessibilityLabel={t(lang, 'lang.label')}>
            {LANGS.map((l) => (
              <Pressable key={l.code} accessibilityRole="button" accessibilityState={{ selected: lang === l.code }} onPress={() => setLang(l.code)} style={[s.lang, lang === l.code && s.langOn]}>
                <Text style={[s.langText, lang === l.code && { color: C.brandInk, fontWeight: '700' }]}>{l.label}</Text>
              </Pressable>
            ))}
          </View>
          {step >= 0 ? (
            <View style={s.steps}>
              {canGoBack ? (
                <Pressable accessibilityRole="button" onPress={() => go(FLOW[step - 1])}>
                  <Text style={s.back}>‹ {t(lang, 'common.back')}</Text>
                </Pressable>
              ) : <View />}
              <Text style={s.stepText}>{step + 1} / {FLOW.length}</Text>
            </View>
          ) : null}
          {payNote ? (
            <View>
              <Note kind="warn">{t(lang, payNote === 'checking' ? 'pay.checking' : 'pay.pending')}</Note>
              {payNote === 'pending' ? <Btn kind="ghost" label={t(lang, 'pay.checkAgain')} onPress={checkAgain} /> : null}
            </View>
          ) : null}
          <Screen lang={lang} d={draft} set={set} go={go} reset={reset} />
          {screen === 'home' && (LEGAL.published || !hasBackend) ? (
            <Pressable accessibilityRole="link" onPress={() => go('info')} style={{ paddingVertical: 16 }}>
              <Text style={{ color: C.ink, textDecorationLine: 'underline', textAlign: 'center' }}>{t(lang, 'info.link')}</Text>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  scroll: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 48, alignItems: 'center' },
  col: { width: '100%', maxWidth: 560 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.brand, alignItems: 'center', justifyContent: 'center' },
  logoText: { fontSize: 24, fontWeight: '800', color: C.brandInk },
  name: { fontSize: 18, fontWeight: '800', color: C.ink },
  tag: { fontSize: 12, color: C.sub },
  badge: { backgroundColor: C.warnBg, borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  badgeText: { fontSize: 12, color: C.warn, fontWeight: '700' },
  langs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 18 },
  lang: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: '#FFFFFF' },
  langOn: { backgroundColor: C.brand, borderColor: C.brand },
  langText: { fontSize: 13, color: C.ink },
  steps: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  back: { fontSize: 15, color: C.sub, fontWeight: '600' },
  stepText: { fontSize: 13, color: C.sub },
});
