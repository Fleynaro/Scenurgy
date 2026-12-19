// Uppercase Cyrillic single-line channels in a 3 by 5 grid. The pen lifts
// at spaces. These are category words, not copies of any tenant artwork.
// Signs are geometry because the lettering must remain legible during a
// street close-up without many per-tenant textures or asynchronous fonts.
export const cyrillic3x5: Readonly<Partial<Record<string, string>>> = {
  А: "MDBFO GI",
  Б: "CAMNLIG",
  В: "MABFIG GILNM",
  Г: "MAC",
  Д: "JBCL JM LO JL",
  Е: "CAMO GI",
  З: "ABFH LN HKL",
  И: "AMCO",
  Й: "AMCO BD",
  К: "AM CGO",
  Л: "MBCO",
  М: "MAHCO",
  Н: "AM GI CO",
  О: "BFLNJDB",
  П: "MACO",
  Р: "MABFIG",
  С: "CBDJNO",
  Т: "AC BN",
  У: "AHC HN",
  Ф: "BN DJLFD",
  Х: "AO MC",
  Ц: "AJLC LO",
  Ч: "AGIC IO",
  Ш: "AMOC BN",
  Ы: "AMNKG CO",
  Ь: "AMNLIHG",
  Я: "OCBDI HM",
};
