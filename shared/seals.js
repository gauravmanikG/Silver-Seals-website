// The OEM number list, used by the Cloudflare site (worker/) and the Node server (server/).
// server/data/seals.json is made from the item master Excels by scripts/import-seals.py.
// Spaces, dashes, dots, slashes and capitals are ignored: "336 f1270" finds "336/F1270"
export const normalise = (s) => String(s).toUpperCase().replace(/[^A-Z0-9]/g, '');

// normalised number -> { number: as written in the Excel, seals: [...] }
export function indexSeals(seals) {
  const index = new Map();
  for (const seal of seals) {
    const oem = seal.fields.find(([name]) => name === 'OEM No.')?.[1] || '';
    // one cell may list several numbers: commas, semicolons, bars, new lines, or a slash with a space beside it
    // (a slash without spaces is part of the number, as in 320/03119, unless both sides are full numbers)
    const parts = oem.split(/[,;|\n]|\s\/|\/\s/).flatMap((part) => {
      // brand names beside the number are dropped: "RENAULT     6000105287", "97146733 VICTOR"
      const number = part.trim().replace(/^[A-Z.]+\s{2,}/, '').replace(/\s+[A-Z]{4,}$/, '').replace(/[\u2010-\u2015]/g, '-');
      return /^\w{6,}\/\w{6,}$/.test(number) ? [number, ...number.split('/')] : [number];
    });
    // brand names and scraps of two or three characters are not OEM numbers
    for (const number of parts) {
      const key = normalise(number);
      if (key.length < 4 || !/\d/.test(key)) continue;
      const entry = index.get(key) || { number, seals: [] };
      if (!entry.seals.includes(seal)) entry.seals.push(seal);
      index.set(key, entry);
    }
  }
  return index;
}
export const lookup = (index, oem) => index.get(normalise(oem));
