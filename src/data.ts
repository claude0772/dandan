import { Platform } from 'react-native';
import type { Key } from './i18n';

/** Card payment through Stripe (the website, and the web-payment button in the iPhone app). Must match PRICE_CENTS on the server. */
export const WEB_PRICE = 27.59;
/** Apple in-app purchase, set in App Store Connect. The app shows the store's own price string when it has one. */
export const APPLE_PRICE = 29.99;
/** The price quoted in the text: the card price on the website, the App Store price in the app. */
export const PRICE = Platform.OS === 'web' ? WEB_PRICE : APPLE_PRICE;

export type County = 'la' | 'orange' | 'sb' | 'riverside' | 'sd' | 'otherCA' | 'notCA';
export type TicketType = 'speeding' | 'redlight' | 'stopsign' | 'phone' | 'carpool' | 'other';
export type Level = 'infraction' | 'misdemeanor' | 'parking';
export type YesNo = 'yes' | 'no' | 'notSure';

export const COUNTIES: County[] = ['la', 'orange', 'sb', 'riverside', 'sd', 'otherCA', 'notCA'];
export const TYPES: TicketType[] = ['speeding', 'redlight', 'stopsign', 'phone', 'carpool', 'other'];
export const LEVELS: Level[] = ['infraction', 'misdemeanor', 'parking'];

/**
 * Court facts per county. Every note comes from the court's own website (see `source`), in our own words.
 * Do not add anything from memory. When a court page changes, update the note, `source` and `checkedOn` together.
 * `mailTo` is set only where the court publishes one address for written-trial paperwork;
 * elsewhere the address depends on the courthouse printed on the ticket.
 */
export type CourtInfo = {
  countyEn: string;
  notes: string[]; // i18n keys
  mailTo: string[] | null;
  source: string;
  checkedOn: string; // YYYY-MM-DD
};

export const COURTS: Record<Exclude<County, 'otherCA' | 'notCA'>, CourtInfo> = {
  la: {
    countyEn: 'Los Angeles',
    notes: ['court.la.1', 'court.la.2', 'court.la.3'],
    mailTo: null,
    source: 'https://www.lacourt.org/division/traffic/TR0037.aspx',
    checkedOn: '2026-12-13',
  },
  orange: {
    countyEn: 'Orange',
    notes: ['court.orange.1', 'court.orange.2'],
    mailTo: null,
    source: 'https://www.occourts.org/divisions/traffic/contesting-your-citation',
    checkedOn: '2026-12-13',
  },
  sb: {
    countyEn: 'San Bernardino',
    notes: ['court.sb.1', 'court.sb.2', 'court.sb.3'],
    mailTo: null,
    source: 'https://sanbernardino.courts.ca.gov/system/files/contestyourtrafficticket.pdf',
    checkedOn: '2026-12-13',
  },
  riverside: {
    countyEn: 'Riverside',
    notes: ['court.riverside.1', 'court.riverside.2', 'court.riverside.3'],
    mailTo: ['Riverside Superior Court', 'Payment Processing Center', '505 S. Buena Vista, Room 201', 'Corona, CA 92882'],
    source: 'https://riverside.courts.ca.gov/system/files/traffic_brochure.pdf',
    checkedOn: '2026-12-13',
  },
  sd: {
    countyEn: 'San Diego',
    notes: ['court.sd.1', 'court.sd.2', 'court.sd.3'],
    mailTo: null,
    source: 'https://www.sdcourt.ca.gov/sites/default/files/sdcourt/generalinformation/forms/trafficforms/mo051.pdf',
    checkedOn: '2026-12-13',
  },
};

/** One question in the facts questionnaire. `en` is the sentence it contributes to the English statement. */
export type Question = {
  id: string;
  label: Key;
  kind: 'text' | 'choice' | 'yesno';
  options?: { value: string; label: Key; en: string }[];
  /** For text answers: sentence with {a}. For yes/no: sentences keyed by answer. */
  en?: string;
  enYesNo?: Partial<Record<YesNo, string>>;
};

export const QUESTIONS: Record<TicketType, Question[]> = {
  speeding: [
    { id: 'limit', label: 'q.speeding.limit', kind: 'text', en: 'The posted speed limit was {a}.' },
    { id: 'cited', label: 'q.speeding.cited', kind: 'text', en: 'The citation states a speed of {a}.' },
    { id: 'own', label: 'q.speeding.own', kind: 'text', en: 'I recall driving at about {a}.' },
    {
      id: 'method', label: 'q.speeding.method', kind: 'choice',
      options: [
        { value: 'radar', label: 'opt.radar', en: 'The officer told me my speed was measured by radar.' },
        { value: 'lidar', label: 'opt.lidar', en: 'The officer told me my speed was measured by lidar.' },
        { value: 'pacing', label: 'opt.pacing', en: 'The officer told me my speed was measured by pacing in a patrol vehicle.' },
        { value: 'aircraft', label: 'opt.aircraft', en: 'The officer told me my speed was measured from an aircraft.' },
        { value: 'unknown', label: 'opt.unknown', en: 'The officer did not tell me how my speed was measured.' },
      ],
    },
    { id: 'conditions', label: 'q.speeding.conditions', kind: 'text', en: 'Traffic, road and weather conditions at the time: {a}.' },
  ],
  redlight: [
    {
      id: 'camera', label: 'q.redlight.camera', kind: 'yesno',
      enYesNo: { yes: 'The citation was issued from an automated camera.', no: 'The citation was issued by an officer at the scene.' },
    },
    {
      id: 'color', label: 'q.redlight.color', kind: 'choice',
      options: [
        { value: 'green', label: 'opt.green', en: 'When I entered the intersection, the signal was green.' },
        { value: 'yellow', label: 'opt.yellow', en: 'When I entered the intersection, the signal was yellow.' },
        { value: 'red', label: 'opt.red', en: 'When I entered the intersection, the signal was red.' },
      ],
    },
    {
      id: 'move', label: 'q.redlight.move', kind: 'choice',
      options: [
        { value: 'straight', label: 'opt.straight', en: 'I was going straight.' },
        { value: 'right', label: 'opt.rightTurn', en: 'I was turning right.' },
        { value: 'left', label: 'opt.leftTurn', en: 'I was turning left.' },
      ],
    },
    { id: 'view', label: 'q.redlight.view', kind: 'text', en: 'Regarding my view of the signal: {a}.' },
  ],
  stopsign: [
    {
      id: 'stopped', label: 'q.stopsign.stopped', kind: 'yesno',
      enYesNo: {
        yes: 'I came to a complete stop.',
        no: 'I did not come to a complete stop.',
        notSure: 'I am not certain whether I came to a complete stop.',
      },
    },
    { id: 'sign', label: 'q.stopsign.sign', kind: 'text', en: 'Regarding the stop sign and limit line: {a}.' },
    { id: 'officer', label: 'q.stopsign.officer', kind: 'text', en: 'The position of the officer when I reached the sign: {a}.' },
  ],
  phone: [
    {
      id: 'holding', label: 'q.phone.holding', kind: 'yesno',
      enYesNo: { yes: 'I was holding a phone in my hand.', no: 'I was not holding a phone in my hand.' },
    },
    { id: 'use', label: 'q.phone.use', kind: 'text', en: 'Regarding use of the phone: {a}.' },
    {
      id: 'moving', label: 'q.phone.moving', kind: 'yesno',
      enYesNo: { yes: 'The vehicle was moving.', no: 'The vehicle was not moving.' },
    },
  ],
  carpool: [
    { id: 'people', label: 'q.carpool.people', kind: 'text', en: 'Number of people in the vehicle, including me: {a}.' },
    { id: 'vehicle', label: 'q.carpool.vehicle', kind: 'text', en: 'Vehicle type and decal: {a}.' },
    { id: 'time', label: 'q.carpool.time', kind: 'text', en: 'Posted carpool hours that I saw: {a}.' },
    { id: 'where', label: 'q.carpool.where', kind: 'text', en: 'Where I entered and left the lane: {a}.' },
  ],
  other: [
    { id: 'code', label: 'q.other.code', kind: 'text', en: 'The citation lists violation code {a}.' },
    { id: 'says', label: 'q.other.says', kind: 'text', en: 'The citation alleges: {a}.' },
  ],
};

export const TYPE_EN: Record<TicketType, string> = {
  speeding: 'speeding',
  redlight: 'a red light violation',
  stopsign: 'a stop sign violation',
  phone: 'a cell phone violation',
  carpool: 'a carpool lane violation',
  other: 'the violation stated on the citation',
};

/**
 * Grounds the user may tick. These follow the Judicial Council's proposal SPR26-39 for the TR-205 that takes
 * effect January 1, 2027. TODO before launch: replace labels and order with the exact wording of the adopted form.
 */
export const DEFENSES: { id: string; label: Key; en: string }[] = [
  { id: 'signage', label: 'defense.signage', en: 'Signs or signals were unclear, missing or not working.' },
  { id: 'impossible', label: 'defense.impossible', en: 'It was impossible to comply in the circumstances.' },
  { id: 'emergency', label: 'defense.emergency', en: 'There was an emergency.' },
  { id: 'didNot', label: 'defense.didNot', en: 'I did not commit the violation.' },
  { id: 'notDriver', label: 'defense.notDriver', en: 'I was not the driver.' },
  { id: 'notOwner', label: 'defense.notOwner', en: 'I do not own the vehicle.' },
  { id: 'other', label: 'defense.other', en: 'Other grounds, explained in this statement.' },
];

/**
 * Who runs the service and the refund terms, shown on the information page (terms, privacy, refunds).
 * Confirmed by the owner on 2026-12-14: operator name, contact email, price (2026-12-15: $29.99 with Apple, card $27.59 so that the card nets $1 more than Apple after fees), and no refund based on the
 * court's decision. While `published` is false the page is linked only in preview builds.
 */
export const LEGAL = {
  published: true,
  operator: 'Kevin Yang',
  email: 'kevin@inventharbor.com',
};
