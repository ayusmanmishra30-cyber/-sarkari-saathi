// Odia → Devanagari letter mapping, so a Hindi voice can read Odia sentences
// aloud when the device has no Odia voice. Both scripts come from the same
// Unicode layout (Odia U+0B00–0B7F, Devanagari U+0900–097F), so most letters map
// by a fixed offset; the few Odia-only letters are mapped by hand.

const SPECIAL = {
  'ୟ': 'य', // ୟ (ya) → य
  'ୱ': 'व', // ୱ (wa) → व
  'ଵ': 'व', // ଵ (va) → व
  'ଡ଼': 'ड़', // ଡ଼ → ड़
  'ଢ଼': 'ढ़', // ଢ଼ → ढ़
  'ୗ': '',       // AU length mark: not needed in Devanagari
  '୰': '',       // isshar (ornamental sign)
};

export function odiaToDevanagari(text) {
  let out = '';
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    if (code < 0x0b00 || code > 0x0b7f) { out += ch; continue; }
    if (ch in SPECIAL) { out += SPECIAL[ch]; continue; }
    out += String.fromCodePoint(code - 0x0b00 + 0x0900);
  }
  return out;
}
