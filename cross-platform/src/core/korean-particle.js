const HANGUL_SYLLABLE_START = 0xac00;
const HANGUL_SYLLABLE_END = 0xd7a3;
const HANGUL_FINAL_COUNT = 28;
const DIGITS_WITH_FINAL_CONSONANT = new Set(["0", "1", "3", "6", "7", "8"]);
const TRAILING_NON_PRONOUNCED = /[\s"'’”)\]\}〉》」』）>.,!?…:;~\-]+$/u;

function topicParticleFor(value) {
  const lastChar = lastPronouncedChar(value);
  if (!lastChar) {
    return "은";
  }

  const codePoint = lastChar.codePointAt(0);
  if (isHangulSyllable(codePoint)) {
    return hasHangulFinalConsonant(codePoint) ? "은" : "는";
  }

  if (DIGITS_WITH_FINAL_CONSONANT.has(lastChar)) {
    return "은";
  }
  if (/^[0-9]$/.test(lastChar)) {
    return "는";
  }

  return "은";
}

function lastPronouncedChar(value) {
  const normalized = String(value ?? "").trim().replace(TRAILING_NON_PRONOUNCED, "");
  return Array.from(normalized).at(-1) ?? "";
}

function isHangulSyllable(codePoint) {
  return codePoint >= HANGUL_SYLLABLE_START && codePoint <= HANGUL_SYLLABLE_END;
}

function hasHangulFinalConsonant(codePoint) {
  return (codePoint - HANGUL_SYLLABLE_START) % HANGUL_FINAL_COUNT !== 0;
}

module.exports = {
  topicParticleFor,
};
