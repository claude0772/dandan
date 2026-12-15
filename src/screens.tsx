import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';

import { appleReady, nativePayAvailable, payOnWeb, payWithApple, type PayResult } from './nativePay';
import { hasBackend, translationEnabled, newTicketId, newTicketSecret, startCheckout, translateStatement, ApiError } from './api';
import { EVIDENCE_KINDS, buildTr205, buildTr220, savePdf, unsupportedChars, type EvidenceKind } from './pdf';
import { LEGAL, COUNTIES, COURTS, DEFENSES, LEVELS, PRICE, WEB_PRICE, QUESTIONS, TYPES, type County, type Level, type TicketType, type YesNo } from './data';
import { formatDate, t, type Key, type Lang } from './i18n';
import { NEW_TRIAL_DAYS, addDays, buildStatement, checkTicket, daysUntil, money, parseDate, parseMoney, type Draft } from './logic';
import { Btn, Card, Choice, Field, H1, H2, Note, P, Row, Tick } from './ui';

export type ScreenId = 'home' | 'info' | 'calc' | 'check' | 'result' | 'disclosure' | 'facts' | 'defenses' | 'evidence' | 'pay' | 'packet' | 'list';

/** Order of the paid flow, used for the step counter and the Back button. */
export const FLOW: ScreenId[] = ['check', 'result', 'disclosure', 'facts', 'defenses', 'evidence', 'pay', 'packet', 'list'];

export type ScreenProps = {
  lang: Lang;
  d: Draft;
  set: (patch: Partial<Draft>) => void;
  go: (s: ScreenId) => void;
  reset: () => void;
};

const yesNo = (lang: Lang, withNotSure: boolean): { value: YesNo; label: string }[] => [
  { value: 'yes', label: t(lang, 'common.yes') },
  { value: 'no', label: t(lang, 'common.no') },
  ...(withNotSure ? [{ value: 'notSure' as YesNo, label: t(lang, 'common.notSure') }] : []),
];

const optional = (lang: Lang, label: string) => `${label} (${t(lang, 'common.optional')})`;

export function Home({ lang, go }: ScreenProps) {
  return (
    <View>
      <H1>{t(lang, 'home.title')}</H1>
      <P>{t(lang, 'home.sub')}</P>
      <Note kind="good">{t(lang, 'home.price', { price: money(PRICE) })}</Note>
      <Btn label={t(lang, 'home.start')} onPress={() => go('check')} />
      <Btn kind="ghost" label={t(lang, 'home.calc')} onPress={() => go('calc')} />
      <Card>
        <H2>{t(lang, 'home.how')}</H2>
        <P>1. {t(lang, 'home.how1')}</P>
        <P>2. {t(lang, 'home.how2')}</P>
        <P>3. {t(lang, 'home.how3')}</P>
      </Card>
      <Note>{t(lang, 'home.notLawFirm')}</Note>
    </View>
  );
}

const INFO_SECTIONS = ['about', 'notlaw', 'refund', 'privacy', 'terms', 'contact'] as const;

/** About, not-a-law-firm notice, refunds, privacy, terms and contact on one page. */
export function Info({ lang, go }: ScreenProps) {
  const vars = { operator: LEGAL.operator, email: LEGAL.email, price: money(PRICE) };
  return (
    <View>
      <H1>{t(lang, 'info.title')}</H1>
      {!hasBackend ? <Note>{t(lang, 'info.draft')}</Note> : null}
      {INFO_SECTIONS.map((sec) => (
        <Card key={sec}>
          <H2>{t(lang, `info.${sec}.h` as Key)}</H2>
          {t(lang, `info.${sec}.b` as Key, vars).split('\n').map((para, i) => <P key={i}>{para}</P>)}
        </Card>
      ))}
      <Btn kind="ghost" label={t(lang, 'common.back')} onPress={() => go('home')} />
    </View>
  );
}

export function Calc({ lang, go }: ScreenProps) {
  const [bail, setBail] = useState('');
  const [school, setSchool] = useState('');
  const b = parseMoney(bail);
  const sc = parseMoney(school) ?? 0;
  return (
    <View>
      <H1>{t(lang, 'calc.title')}</H1>
      <P dim>{t(lang, 'calc.intro')}</P>
      <Field label={t(lang, 'calc.bail')} value={bail} onChange={setBail} numeric placeholder="0.00" />
      <Field label={optional(lang, t(lang, 'calc.school'))} value={school} onChange={setSchool} numeric placeholder="0.00" />
      {b !== null ? (
        <View>
          <Card>
            <H2>{t(lang, 'calc.pay')}</H2>
            <P>{t(lang, 'calc.payTotal', { a: money(b + sc) })}</P>
          </Card>
          <Card>
            <H2>{t(lang, 'calc.contest')}</H2>
            <P>{t(lang, 'calc.contestTotal', { a: money(b), price: money(PRICE) })}</P>
          </Card>
          <Note>{t(lang, 'calc.note')}</Note>
        </View>
      ) : null}
      <Btn label={t(lang, 'home.start')} onPress={() => go('check')} />
      <Btn kind="ghost" label={t(lang, 'common.back')} onPress={() => go('home')} />
    </View>
  );
}

export function Check({ lang, d, set, go }: ScreenProps) {
  const [error, setError] = useState<Key | null>(null);
  const c = d.check;
  const upd = (patch: Partial<Draft['check']>) => set({ check: { ...c, ...patch } });
  const submit = () => {
    if (!c.county || !c.level || !c.due.trim()) return setError('check.needAnswers');
    if (!parseDate(c.due)) return setError('check.badDate');
    setError(null);
    go('result');
  };
  return (
    <View>
      <H1>{t(lang, 'check.title')}</H1>
      <Choice<County>
        label={t(lang, 'check.county')}
        value={c.county}
        onChange={(county) => upd({ county })}
        options={COUNTIES.map((v) => ({ value: v, label: t(lang, `county.${v}` as Key) }))}
      />
      <Choice<TicketType>
        label={t(lang, 'check.type')}
        value={c.type}
        onChange={(type) => upd({ type })}
        options={TYPES.map((v) => ({ value: v, label: t(lang, `type.${v}` as Key) }))}
      />
      <Choice<Level>
        label={t(lang, 'check.level')}
        value={c.level}
        onChange={(level) => upd({ level })}
        options={LEVELS.map((v) => ({ value: v, label: t(lang, `level.${v}` as Key) }))}
      />
      <Choice<YesNo> label={t(lang, 'check.mandatory')} value={c.mandatory} onChange={(mandatory) => upd({ mandatory })} options={yesNo(lang, true)} />
      <Field label={t(lang, 'check.due')} hint={t(lang, 'check.dueHint')} value={c.due} onChange={(due) => upd({ due })} placeholder="01/31/2027" />
      <Field label={optional(lang, t(lang, 'check.bail'))} value={c.bail} onChange={(bail) => upd({ bail })} numeric placeholder="0.00" />
      <Field label={optional(lang, t(lang, 'check.citation'))} value={c.citation} onChange={(citation) => upd({ citation })} />
      {error ? <Note kind="bad">{t(lang, error)}</Note> : null}
      <Btn label={t(lang, 'check.submit')} onPress={submit} />
    </View>
  );
}

export function Result({ lang, d, set, go, reset }: ScreenProps) {
  const c = d.check;
  const r = checkTicket(c);
  if (!r.ok) {
    return (
      <View>
        <H1>{t(lang, 'result.noTitle')}</H1>
        {r.reasons.map((k) => (
          <Note key={k} kind="bad">{t(lang, k)}</Note>
        ))}
        <P dim>{t(lang, 'result.noCharge')}</P>
        <Btn kind="ghost" label={t(lang, 'common.back')} onPress={() => go('check')} />
        <Btn kind="ghost" label={t(lang, 'common.startOver')} onPress={reset} />
      </View>
    );
  }
  const bail = parseMoney(c.bail);
  const known = c.county && c.county !== 'otherCA' && c.county !== 'notCA' ? COURTS[c.county] : null;
  return (
    <View>
      <H1>{t(lang, 'result.okTitle')}</H1>
      <Card>
        {r.due ? <Row k={t(lang, 'result.due')} v={formatDate(lang, r.due)} /> : null}
        <Row k={t(lang, 'result.bail')} v={bail !== null ? money(bail) : t(lang, 'result.bailUnknown')} />
        {c.county ? <Row k={t(lang, 'result.court')} v={t(lang, 'result.courtName', { county: t(lang, `county.${c.county}` as Key) })} /> : null}
      </Card>
      {r.due ? <Note kind="good">{t(lang, 'result.daysLeft', { n: daysUntil(r.due) })}</Note> : null}
      {c.mandatory === 'notSure' ? <Note kind="warn">{t(lang, 'result.notSureMandatory')}</Note> : null}
      <Note kind="warn">{t(lang, 'result.online')}</Note>
      {known ? (
        <Card>
          <H2>{t(lang, 'court.title')}</H2>
          {known.notes.map((k) => <P key={k}>• {t(lang, k as Key)}</P>)}
          {known.mailTo ? known.mailTo.map((line) => <P key={line}>{line}</P>) : null}
          <P dim>{t(lang, 'court.source', { date: formatDate(lang, new Date(known.checkedOn + 'T12:00:00')) })}</P>
        </Card>
      ) : <Note>{t(lang, 'result.otherCounty')}</Note>}
      <Btn label={t(lang, 'common.continue')} onPress={() => go('disclosure')} />
    </View>
  );
}

export function Disclosure({ lang, d, set, go }: ScreenProps) {
  const refund: Key = Platform.OS === 'web' ? 'disclosure.4web' : 'disclosure.4ios';
  return (
    <View>
      <H1>{t(lang, 'disclosure.title')}</H1>
      <Card>
        <P>1. {t(lang, 'disclosure.1')}</P>
        <P>2. {t(lang, 'disclosure.2')}</P>
        <P>3. {t(lang, 'disclosure.3')}</P>
        <P>4. {t(lang, refund, { price: money(PRICE) })}</P>
      </Card>
      <Tick label={t(lang, 'disclosure.agree')} checked={d.agreed} onToggle={() => set({ agreed: !d.agreed })} />
      <Btn label={t(lang, 'common.continue')} disabled={!d.agreed} onPress={() => go('facts')} />
    </View>
  );
}

export function Facts({ lang, d, set, go }: ScreenProps) {
  const [error, setError] = useState(false);
  const type: TicketType = d.check.type ?? 'other';
  const ans = (id: string, v: string) => set({ answers: { ...d.answers, [id]: v } });
  const next = () => {
    const anyAnswer = d.story.trim() || Object.values(d.answers).some((v) => v.trim());
    if (!d.when.trim() || !d.where.trim() || !anyAnswer) return setError(true);
    setError(false);
    go('defenses');
  };
  return (
    <View>
      <H1>{t(lang, 'facts.title')}</H1>
      <Note kind="warn">{t(lang, 'facts.intro')}</Note>
      <Note>{t(lang, 'facts.silent')}</Note>
      <Field label={t(lang, 'facts.when')} value={d.when} onChange={(when) => set({ when })} />
      <Field label={t(lang, 'facts.where')} value={d.where} onChange={(where) => set({ where })} />
      {QUESTIONS[type].map((q) =>
        q.kind === 'text' ? (
          <Field key={q.id} label={t(lang, q.label)} value={d.answers[q.id] ?? ''} onChange={(v) => ans(q.id, v)} />
        ) : q.kind === 'yesno' ? (
          <Choice<YesNo> key={q.id} label={t(lang, q.label)} value={(d.answers[q.id] as YesNo) ?? null} onChange={(v) => ans(q.id, v)} options={yesNo(lang, !!q.enYesNo?.notSure)} />
        ) : (
          <Choice<string>
            key={q.id}
            label={t(lang, q.label)}
            value={d.answers[q.id] ?? null}
            onChange={(v) => ans(q.id, v)}
            options={(q.options ?? []).map((o) => ({ value: o.value, label: t(lang, o.label) }))}
          />
        ),
      )}
      <Note>{t(lang, 'facts.english')}</Note>
      <Field label={t(lang, 'facts.story')} hint={t(lang, 'facts.storyHint')} value={d.story} onChange={(story) => set({ story })} multiline />
      {error ? <Note kind="bad">{t(lang, 'facts.needStory')}</Note> : null}
      <Btn label={t(lang, 'common.continue')} onPress={next} />
    </View>
  );
}

export function Defenses({ lang, d, set, go }: ScreenProps) {
  const toggle = (id: string) => set({ defenses: d.defenses.includes(id) ? d.defenses.filter((x) => x !== id) : [...d.defenses, id] });
  return (
    <View>
      <H1>{t(lang, 'defenses.title')}</H1>
      <P dim>{t(lang, 'defenses.intro')}</P>
      <Card>
        {DEFENSES.map((x) => (
          <Tick key={x.id} label={t(lang, x.label)} checked={d.defenses.includes(x.id)} onToggle={() => toggle(x.id)} />
        ))}
      </Card>
      <Choice<YesNo> label={t(lang, 'defenses.trafficSchool')} value={d.trafficSchool} onChange={(trafficSchool) => set({ trafficSchool })} options={yesNo(lang, false)} />
      <Note>{t(lang, 'defenses.formNote')}</Note>
      <Btn label={t(lang, 'common.continue')} onPress={() => go('evidence')} />
    </View>
  );
}

export function Evidence({ lang, d, set, go }: ScreenProps) {
  const items = d.evidence;
  return (
    <View>
      <H1>{t(lang, 'evidence.title')}</H1>
      <P dim>{t(lang, 'evidence.intro')}</P>
      {items.map((e, i) => (
        <Card key={i}>
          <Field label={`Exhibit ${String.fromCharCode(65 + i)}`} value={e} onChange={(v) => set({ evidence: items.map((x, j) => (j === i ? v : x)) })} placeholder={t(lang, 'evidence.placeholder')} />
          <Choice label={t(lang, 'evidence.kind')} options={EVIDENCE_KINDS.map((k) => ({ value: k, label: t(lang, `ekind.${k}` as Key) }))} value={(d.evidenceKinds[i] as EvidenceKind | undefined) ?? null} onChange={(k) => set({ evidenceKinds: items.map((_, j) => (j === i ? k : d.evidenceKinds[j] ?? 'other')) })} />
          <Btn kind="ghost" label={t(lang, 'evidence.remove')} onPress={() => set({ evidence: items.filter((_, j) => j !== i), evidenceKinds: items.map((_, j) => d.evidenceKinds[j] ?? 'other').filter((_, j) => j !== i) })} />
        </Card>
      ))}
      <Btn kind="ghost" label={t(lang, 'evidence.add')} onPress={() => set({ evidence: [...items, ''] })} />
      <Note kind="warn">{t(lang, 'evidence.tips')}</Note>
      <Note>{t(lang, 'evidence.photosNext')}</Note>
      <Btn label={t(lang, 'common.continue')} onPress={() => go('pay')} />
    </View>
  );
}

export function Pay({ lang, d, set, go }: ScreenProps) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // iPhone: the App Store's own price string for one ticket, null while loading or when Apple payment is unavailable.
  const [applePrice, setApplePrice] = useState<string | null | undefined>(undefined);
  const native = nativePayAvailable && hasBackend;
  useEffect(() => {
    if (native) appleReady().then(setApplePrice);
  }, [native]);
  const unlock = () => {
    set({ paid: true, statement: d.statement ?? buildStatement(d) });
    go('packet');
  };
  // Saved before leaving for the payment, so the purchase can be matched when the user comes back.
  const ids = () => {
    const ticketId = d.ticketId || newTicketId();
    const ticketSecret = d.ticketSecret || newTicketSecret();
    set({ ticketId, ticketSecret });
    return { ticketId, ticketSecret };
  };
  const nativeResult = (r: PayResult, failKey: Key) => {
    if (r === 'paid') return unlock();
    setErr(t(lang, r === 'cancelled' ? 'pay.cancelled' : r === 'pending' ? 'pay.pending' : failKey));
  };
  const payApple = async () => {
    setBusy(true);
    setErr(null);
    const { ticketId, ticketSecret } = ids();
    nativeResult(await payWithApple(ticketId, ticketSecret), 'pay.appleFail');
    setBusy(false);
  };
  const payCard = async () => {
    setBusy(true);
    setErr(null);
    const { ticketId, ticketSecret } = ids();
    nativeResult(await payOnWeb(ticketId, ticketSecret, lang), 'pay.error');
    setBusy(false);
  };
  const pay = async () => {
    if (!hasBackend) return unlock();
    setBusy(true);
    setErr(null);
    try {
      const { ticketId, ticketSecret } = ids();
      const r = await startCheckout(ticketId, ticketSecret, window.location.origin + window.location.pathname, lang);
      if (r.paid) return unlock();
      if (r.url) {
        window.location.assign(r.url);
        return;
      }
      setErr(t(lang, 'pay.error'));
    } catch {
      setErr(t(lang, 'pay.error'));
    }
    setBusy(false);
  };
  if (native) {
    return (
      <View>
        <H1>{t(lang, 'pay.title')}</H1>
        <Card>
          <Row k={t(lang, 'pay.item')} v={applePrice || money(PRICE)} />
        </Card>
        <Btn label={t(lang, 'pay.apple', { price: applePrice || money(PRICE) })} disabled={busy || !applePrice} onPress={payApple} />
        {applePrice === null ? <Note kind="warn">{t(lang, 'pay.appleOff')}</Note> : null}
        <Btn label={t(lang, 'pay.webCard', { price: money(WEB_PRICE) })} kind="ghost" disabled={busy} onPress={payCard} />
        <Note>{t(lang, 'pay.webNote')}</Note>
        {err ? <Note kind="warn">{err}</Note> : null}
        <P dim>{t(lang, 'pay.noGuarantee')}</P>
      </View>
    );
  }
  return (
    <View>
      <H1>{t(lang, 'pay.title')}</H1>
      <Card>
        <Row k={t(lang, 'pay.item')} v={money(PRICE)} />
      </Card>
      {!hasBackend ? <Note kind="warn">{t(lang, 'pay.simNote')}</Note> : <Note>{t(lang, 'pay.secure')}</Note>}
      <Btn label={hasBackend ? t(lang, 'pay.buttonReal', { price: money(PRICE) }) : t(lang, 'pay.button')} disabled={busy} onPress={pay} />
      {err ? <Note kind="warn">{err}</Note> : null}
      <P dim>{t(lang, 'pay.noGuarantee')}</P>
    </View>
  );
}

function formError(lang: Lang, code: string): string {
  if (code.startsWith('unsupported:')) return t(lang, 'form.notEnglish', { chars: code.slice(12) });
  const known: Record<string, Key> = { preview: 'form.previewOnly', unpaid: 'form.unpaid', limit: 'form.limit' };
  return t(lang, known[code] ?? 'form.failed');
}

export function Packet({ lang, d, set, go }: ScreenProps) {
  const [msg, setMsg] = useState<{ kind: 'warn' | 'good'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const statement = d.statement ?? buildStatement(d);
  const ready = d.fullName.trim() !== '' && d.mailAddr.trim() !== '';
  const [trBusy, setTrBusy] = useState(false);
  const [trErr, setTrErr] = useState<string | null>(null);
  const needsEnglish = unsupportedChars(statement) !== '';
  const doTranslate = async () => {
    setTrBusy(true);
    setTrErr(null);
    try {
      const { english } = await translateStatement(d.ticketId, d.ticketSecret, statement);
      set({ statementOriginal: statement, statement: english });
    } catch (e) {
      setTrErr(t(lang, e instanceof ApiError && e.code === 'limit' ? 'tr.limit' : 'tr.error'));
    }
    setTrBusy(false);
  };
  const make = async () => {
    setMsg(null);
    setBusy(true);
    try {
      await savePdf(await buildTr205({ ...d, statement }), 'DanDan-TR-205.pdf');
      setMsg({ kind: 'good', text: t(lang, d.evidence.some((e) => e.trim()) ? 'form.madeCount' : 'form.made') });
    } catch (e) {
      const m = e instanceof Error ? e.message : '';
      setMsg({ kind: 'warn', text: formError(lang, m) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <View>
      <H1>{t(lang, 'packet.title')}</H1>
      <Field label={t(lang, 'packet.statement')} value={d.statement ?? buildStatement(d)} onChange={(statement) => set({ statement })} multiline />
      {needsEnglish && !(hasBackend && translationEnabled) ? <Note kind="warn">{t(lang, 'tr.writeEnglish')}</Note> : null}
      {hasBackend && translationEnabled && needsEnglish ? (
        <Card>
          <P>{t(lang, 'tr.need')}</P>
          <Btn label={t(lang, 'tr.button')} disabled={trBusy} onPress={doTranslate} />
          {trErr ? <Note kind="warn">{trErr}</Note> : null}
        </Card>
      ) : null}
      {d.statementOriginal ? (
        <Card>
          <H2>{t(lang, 'tr.original')}</H2>
          <P>{d.statementOriginal}</P>
          <Note kind="warn">{t(lang, 'tr.check')}</Note>
        </Card>
      ) : null}
      <Card>
        <H2>{t(lang, 'packet.contents')}</H2>
        {(['packet.c1', 'packet.c2', 'packet.c3', 'packet.c4', 'packet.c5'] as Key[]).map((k, i) => (
          <P key={k}>{i + 1}. {t(lang, k)}</P>
        ))}
      </Card>
      <Card>
        <H2>{t(lang, 'form.title')}</H2>
        <Field label={t(lang, 'form.fullName')} value={d.fullName} onChange={(fullName) => set({ fullName })} />
        <Field label={t(lang, 'form.mailAddr')} value={d.mailAddr} onChange={(mailAddr) => set({ mailAddr })} />
        <Field label={optional(lang, t(lang, 'form.caseNumber'))} value={d.caseNumber} onChange={(caseNumber) => set({ caseNumber })} />
        <P dim>{t(lang, 'form.courtHint')}</P>
        <Field label={optional(lang, t(lang, 'form.courtBranch'))} value={d.courtBranch} onChange={(courtBranch) => set({ courtBranch })} />
        <Field label={optional(lang, t(lang, 'form.courtStreet'))} value={d.courtStreet} onChange={(courtStreet) => set({ courtStreet })} />
        <Field label={optional(lang, t(lang, 'form.courtCityZip'))} value={d.courtCityZip} onChange={(courtCityZip) => set({ courtCityZip })} />
      </Card>
      <Note kind="warn">{t(lang, 'packet.formVersion')}</Note>
      <Btn label={t(lang, 'form.download205')} disabled={!ready || busy} onPress={make} />
      {!ready ? <P dim>{t(lang, 'form.needName')}</P> : null}
      {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
      <Btn kind="ghost" label={t(lang, 'packet.toChecklist')} onPress={() => go('list')} />
    </View>
  );
}

export function Checklist({ lang, d, set, reset }: ScreenProps) {
  const [done, setDone] = useState<boolean[]>([false, false, false, false, false]);
  const c = d.check;
  const bail = parseMoney(c.bail);
  const due = parseDate(c.due);
  const decision = parseDate(d.decisionMailed);
  const steps: Key[] = ['list.1', 'list.2', 'list.3', 'list.4', 'list.5'];
  const [msg220, setMsg220] = useState<string | null>(null);
  const court = c.county && c.county !== 'otherCA' && c.county !== 'notCA' ? COURTS[c.county] : null;
  return (
    <View>
      <H1>{t(lang, 'list.title')}</H1>
      <Card>
        {due ? <Row k={t(lang, 'result.due')} v={formatDate(lang, due)} /> : null}
        <Row k={t(lang, 'result.bail')} v={bail !== null ? money(bail) : t(lang, 'result.bailUnknown')} />
      </Card>
      <Card>
        {steps.map((k, i) => (
          <Tick key={k} label={t(lang, k)} checked={done[i]} onToggle={() => setDone(done.map((x, j) => (j === i ? !x : x)))} />
        ))}
      </Card>
      <Card>
        <H2>{t(lang, 'list.cover')}</H2>
        <P>{t(lang, 'list.coverTo')}</P>
        {court ? <P>Superior Court of California, County of {court.countyEn}</P> : null}
        {court?.mailTo ? court.mailTo.slice(1).map((line) => <P key={line}>{line}</P>) : null}
        <P dim>{t(lang, court?.mailTo ? 'list.coverCheck' : 'list.coverAddr')}</P>
      </Card>
      <Field label={optional(lang, t(lang, 'list.tracking'))} value={d.tracking} onChange={(tracking) => set({ tracking })} />
      <Field label={optional(lang, t(lang, 'list.mailed'))} hint={t(lang, 'check.dueHint')} value={d.mailed} onChange={(mailed) => set({ mailed })} />
      <Card>
        <H2>{t(lang, 'list.decision')}</H2>
        <Field label={t(lang, 'list.decisionDate')} hint={t(lang, 'check.dueHint')} value={d.decisionMailed} onChange={(decisionMailed) => set({ decisionMailed })} />
        {decision ? <Note kind="warn">{t(lang, 'list.newTrial', { date: formatDate(lang, addDays(decision, NEW_TRIAL_DAYS)) })}</Note> : null}
        <P dim>{t(lang, 'list.newTrialNote')}</P>
        <Field label={t(lang, 'list.violations')} hint={t(lang, 'list.violationsHint')} value={d.violations} onChange={(violations) => set({ violations })} />
        <Btn
          kind="ghost"
          label={t(lang, 'form.download220')}
          disabled={!decision || !d.fullName.trim() || !d.violations.trim()}
          onPress={async () => {
            setMsg220(null);
            try {
              await savePdf(await buildTr220(d), 'DanDan-TR-220.pdf');
              setMsg220(t(lang, 'form.made'));
            } catch (e) {
              const m = e instanceof Error ? e.message : '';
              setMsg220(formError(lang, m));
            }
          }}
        />
        {msg220 ? <Note>{msg220}</Note> : null}
      </Card>
      <Note>{t(lang, 'list.saved')}</Note>
      <Btn kind="ghost" label={t(lang, 'common.startOver')} onPress={reset} />
    </View>
  );
}
