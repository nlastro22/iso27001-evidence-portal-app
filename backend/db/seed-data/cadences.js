// Zadani rokovi valjanosti dokaza (koliko dana dokaz vrijedi prije nego što treba novi)

export const cadences = [
  { id: 1, name: "Godišnji pregled", days: 365 },
  { id: 2, name: "Edukacija", days: 365 },
  { id: 3, name: "Pregled prava pristupa", days: 90 },
  { id: 4, name: "Pravila vatrozida", days: 180 },
];

// Kontrole koje imaju poseban rok. Sve ostale dobivaju "Godišnji pregled".
export const cadenceByRequirement = {
  "A.6.3": 2, // edukacija -> 12 mjeseci
  7.2: 2,
  7.3: 2,
  "A.5.18": 3, // pregled prava pristupa -> 90 dana
  "A.8.2": 3,
  "A.8.20": 4, // pravila vatrozida -> 6 mjeseci
  "A.8.22": 4,
};
