/**
 * The words of the capability drawings, in the three languages of the site:
 * what a soldier reads on a picture, a few at a time (`capability-diagrams.ts`
 * draws them). Product names and the demo's feed names are the same
 * everywhere. Each drawing uses at most twelve of them.
 *
 * The terms are the site's own: `home.capabilities` in `src/locales`.
 */
import type { Locale } from "../../shared/content-schema";

const same = (s: string): Record<Locale, string> => ({ en: s, fi: s, sv: s });

export const WORDS = {
  // Product names and the demo's own names: never translated.
  atak: same("ATAK"),
  elementX: same("Element X"),
  tak: same("TAK"),
  matrix: same("Matrix"),
  voice: same("Voice"),
  cryptpad: same("CryptPad"),
  mediamtx: same("MediaMTX"),
  deployApp: same("Deploy App"),
  battleLog: same("BattleLog"),
  know: same("Know"),
  winTak: same("WinTAK"),
  iTak: same("iTAK"),
  takTracker: same("TAK Tracker"),
  openTakIcu: same("OpenTAK ICU"),
  uasTool: same("UAS Tool"),
  toc: same("TOC"),
  feedPlatoon: same("platoon1"),
  feedUav: same("uav"),
  internet: same("Internet"),
  hq: { en: "HQ", fi: "Esikunta", sv: "HQ" },

  chat: { en: "Chat", fi: "Keskustelu", sv: "Chatt" },
  ptt: { en: "Push-to-talk", fi: "Tangenttipuhe", sv: "Push-to-talk" },
  voiceCall: { en: "Voice call", fi: "Äänipuhelu", sv: "Röstsamtal" },
  videoCall: { en: "Video call", fi: "Videopuhelu", sv: "Videosamtal" },
  server: { en: "Server", fi: "Palvelin", sv: "Server" },
  admin: { en: "Admin", fi: "Ylläpitäjä", sv: "Admin" },
  newSoldier: { en: "New soldier", fi: "Uusi sotilas", sv: "Ny soldat" },
  inviteCode: { en: "Invite code", fi: "Kutsukoodi", sv: "Inbjudningskod" },
  everyApp: { en: "Every app", fi: "Kaikki sovellukset", sv: "Alla appar" },
  yours: { en: "Yours", fi: "Omasi", sv: "Din egen" },
  camera: { en: "Camera", fi: "Kamera", sv: "Kamera" },
  drone: { en: "Drone", fi: "Lennokki", sv: "Drönare" },
  phone: { en: "Phone", fi: "Puhelin", sv: "Telefon" },
  unit: { en: "Your unit", fi: "Yksikkösi", sv: "Ditt förband" },
  otherUnit: {
    en: "Another unit",
    fi: "Toinen yksikkö",
    sv: "Annat förband",
  },
  groupsRoles: {
    en: "Groups and roles",
    fi: "Ryhmät ja roolit",
    sv: "Grupper och roller",
  },
  link: { en: "Link", fi: "Yhdistä", sv: "Länka" },
  map: { en: "Map", fi: "Kartta", sv: "Karta" },
  video: { en: "Video", fi: "Video", sv: "Video" },
  live: { en: "Live", fi: "Suora", sv: "Direkt" },
  vehicle: { en: "Vehicle", fi: "Ajoneuvo", sv: "Fordon" },
  truck: { en: "Truck", fi: "Kuorma-auto", sv: "Lastbil" },
  droneTeam: { en: "Drone team", fi: "Lennokkiryhmä", sv: "Drönargrupp" },
  corridor: { en: "Corridor", fi: "Käytävä", sv: "Korridor" },
  mission: { en: "Mission", fi: "Tehtävä", sv: "Uppdrag" },
} as const satisfies Record<string, Record<Locale, string>>;

export type WordId = keyof typeof WORDS;

/** The words of one language. */
export type Words = Record<WordId, string>;

export function wordsOf(locale: Locale): Words {
  const out = {} as Record<string, string>;
  for (const [id, forms] of Object.entries(WORDS)) out[id] = forms[locale];
  return out as Words;
}
