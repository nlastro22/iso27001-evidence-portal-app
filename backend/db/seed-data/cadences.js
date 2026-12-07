// Koliko često treba prikupiti novi dokaz za neki zahtjev.

export const cadences = [
  { id: 1, name: "Godišnje", days: 365 },
  { id: 2, name: "Polugodišnje", days: 180 },
  { id: 3, name: "Tromjesečno", days: 90 },
  { id: 4, name: "Mjesečno", days: 30 },
];

const YEARLY = 1;
const HALF_YEARLY = 2;
const QUARTERLY = 3;
const MONTHLY = 4;

// Zahtjevi koji se provjeravaju češće od jednom godišnje.
// Sve što nije navedeno (politike, ugovori, edukacija, interni audit...) je "Godišnje".
export const cadenceByRequirement = {
  // Mjesečno: tehničke stvari koje se brzo mijenjaju
  "A.8.7": MONTHLY, // zaštita od zlonamjernog softvera (antivirus izvještaj)
  "A.8.8": MONTHLY, // ranjivosti i zakrpe
  "A.8.13": MONTHLY, // test vraćanja sigurnosne kopije
  "A.8.15": MONTHLY, // pregled logova
  "A.8.16": MONTHLY, // nadzor sustava

  // Tromjesečno: prava pristupa, promjene, praćenje
  "A.5.7": QUARTERLY, // obavještajni podaci o prijetnjama
  "A.5.16": QUARTERLY, // upravljanje identitetima
  "A.5.18": QUARTERLY, // pregled prava pristupa (zadano u projektu: 90 dana)
  "A.7.2": QUARTERLY, // fizički ulaz (evidencija ulazaka)
  "A.8.2": QUARTERLY, // privilegirana prava pristupa
  "A.8.9": QUARTERLY, // upravljanje konfiguracijom
  "A.8.32": QUARTERLY, // upravljanje promjenama
  9.1: QUARTERLY, // nadzor i mjerenje ISMS-a

  // Polugodišnje: mreža i oprema
  "A.5.22": HALF_YEARLY, // praćenje dobavljača
  "A.7.4": HALF_YEARLY, // video nadzor i alarmi
  "A.7.13": HALF_YEARLY, // održavanje opreme
  "A.8.1": HALF_YEARLY, // korisnički uređaji
  "A.8.6": HALF_YEARLY, // upravljanje kapacitetima
  "A.8.20": HALF_YEARLY, // pravila vatrozida (zadano u projektu: 6 mjeseci)
  "A.8.21": HALF_YEARLY, // mrežne usluge
  "A.8.22": HALF_YEARLY, // segmentacija mreže
  "A.8.29": HALF_YEARLY, // sigurnosno testiranje
};

export const DEFAULT_CADENCE = YEARLY;
