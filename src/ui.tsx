import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

export const C = {
  bg: '#FFF9EC',
  card: '#FFFFFF',
  ink: '#1F2430',
  sub: '#5B6472',
  line: '#E7DFCC',
  brand: '#FFC533',
  brandInk: '#3B2A00',
  good: '#0F7B55',
  goodBg: '#E6F6EF',
  warn: '#9A5B00',
  warnBg: '#FFF1D6',
  bad: '#A8322B',
  badBg: '#FCE9E7',
};

export function H1({ children }: { children: ReactNode }) {
  return <Text accessibilityRole="header" style={s.h1}>{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text style={s.h2}>{children}</Text>;
}
export function P({ children, dim }: { children: ReactNode; dim?: boolean }) {
  return <Text style={[s.p, dim && { color: C.sub }]}>{children}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

export function Note({ children, kind = 'info' }: { children: ReactNode; kind?: 'info' | 'warn' | 'good' | 'bad' }) {
  const bg = kind === 'warn' ? C.warnBg : kind === 'good' ? C.goodBg : kind === 'bad' ? C.badBg : '#F3EFE4';
  const fg = kind === 'warn' ? C.warn : kind === 'good' ? C.good : kind === 'bad' ? C.bad : C.sub;
  return (
    <View style={[s.note, { backgroundColor: bg }]}>
      <Text style={[s.noteText, { color: fg }]}>{children}</Text>
    </View>
  );
}

export function Btn({ label, onPress, kind = 'primary', disabled }: { label: string; onPress: () => void; kind?: 'primary' | 'ghost'; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.btn, kind === 'ghost' ? s.btnGhost : s.btnPrimary, disabled && { opacity: 0.4 }, pressed && { opacity: 0.8 }]}
    >
      <Text style={[s.btnText, kind === 'ghost' && { color: C.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  numeric?: boolean;
}) {
  return (
    <View style={s.field}>
      <Text style={s.label}>{props.label}</Text>
      {props.hint ? <Text style={s.hint}>{props.hint}</Text> : null}
      <TextInput
        accessibilityLabel={props.label}
        value={props.value}
        onChangeText={props.onChange}
        placeholder={props.placeholder}
        placeholderTextColor="#A39B88"
        multiline={props.multiline}
        keyboardType={props.numeric ? 'decimal-pad' : 'default'}
        style={[s.input, props.multiline && { minHeight: 110, textAlignVertical: 'top' }]}
      />
    </View>
  );
}

export function Choice<T extends string>(props: { label: string; options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={s.field} accessibilityRole="radiogroup">
      <Text style={s.label}>{props.label}</Text>
      <View style={s.options}>
        {props.options.map((o) => {
          const on = props.value === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => props.onChange(o.value)}
              style={[s.option, on && s.optionOn]}
            >
              <Text style={[s.optionText, on && { color: C.brandInk, fontWeight: '700' }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Tick({ label, checked, onToggle }: { label: string; checked: boolean; onToggle: () => void }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onToggle} style={s.tick}>
      <View style={[s.box, checked && s.boxOn]}>{checked ? <Text style={s.boxMark}>✓</Text> : null}</View>
      <Text style={s.tickText}>{label}</Text>
    </Pressable>
  );
}

export function Row({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowK}>{k}</Text>
      <Text style={s.rowV}>{v}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '800', color: C.ink, marginBottom: 10 },
  h2: { fontSize: 17, fontWeight: '700', color: C.ink, marginTop: 6, marginBottom: 8 },
  p: { fontSize: 16, lineHeight: 24, color: C.ink, marginBottom: 10 },
  card: { backgroundColor: C.card, borderRadius: 16, borderWidth: 1, borderColor: C.line, padding: 16, marginBottom: 14 },
  note: { borderRadius: 12, padding: 12, marginBottom: 12 },
  noteText: { fontSize: 14, lineHeight: 21 },
  btn: { borderRadius: 14, paddingVertical: 14, paddingHorizontal: 18, alignItems: 'center', marginBottom: 10 },
  btnPrimary: { backgroundColor: C.ink },
  btnGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.line },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  field: { marginBottom: 16 },
  label: { fontSize: 15, fontWeight: '700', color: C.ink, marginBottom: 6 },
  hint: { fontSize: 13, color: C.sub, marginBottom: 6 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, color: C.ink },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { borderWidth: 1, borderColor: C.line, backgroundColor: '#FFFFFF', borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14 },
  optionOn: { backgroundColor: C.brand, borderColor: C.brand },
  optionText: { fontSize: 15, color: C.ink },
  tick: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: C.sub, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: C.ink, borderColor: C.ink },
  boxMark: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', lineHeight: 18 },
  tickText: { flex: 1, fontSize: 16, lineHeight: 23, color: C.ink },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1EBDC' },
  rowK: { fontSize: 14, color: C.sub, flexShrink: 0 },
  rowV: { fontSize: 15, color: C.ink, fontWeight: '600', flex: 1, textAlign: 'right' },
});
