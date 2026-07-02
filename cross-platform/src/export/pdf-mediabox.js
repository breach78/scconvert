const CHROMIUM_A4 = Buffer.from("/MediaBox [0 0 594.95996 841.91998]", "ascii");
const SWIFT_PAGE_BOX = Buffer.from("/MediaBox [0 0 595.20000 841.80000]", "ascii");

function normalizeChromiumA4MediaBox(pdf) {
  let offset = pdf.indexOf(CHROMIUM_A4);
  if (offset === -1) {
    return pdf;
  }

  const normalized = Buffer.from(pdf);
  while (offset !== -1) {
    SWIFT_PAGE_BOX.copy(normalized, offset);
    offset = normalized.indexOf(CHROMIUM_A4, offset + SWIFT_PAGE_BOX.length);
  }

  return normalized;
}

module.exports = {
  normalizeChromiumA4MediaBox,
};
