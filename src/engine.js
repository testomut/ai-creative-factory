// Portable core: no external dependencies, filesystem access or network.
// Used by both the CLI and the bundled n8n Code node.
const FORMATS = {
  square: { width: 1080, height: 1080 },
  story: { width: 1080, height: 1920 },
  landscape: { width: 1200, height: 628 }
};
const LOCALES = ['en', 'fr', 'uk'];
const DEMO_COPY = {
  en: { headline: 'Make room for good things.', body: 'Discover a fresh take on everyday essentials.', cta: 'Explore now' },
  fr: { headline: 'Place aux belles choses.', body: 'Redécouvrez les essentiels du quotidien.', cta: 'Découvrir' },
  uk: { headline: 'Місце для хороших речей.', body: 'Погляньте по-новому на щоденні потреби.', cta: 'Дізнатися більше' }
};
function fail(message) { throw new Error(message); }
function str(v, key, max) {
  if (typeof v !== 'string' || !v.trim() || Array.from(v.trim()).length > max || /[\u0000-\u001f\u007f]/.test(v)) {
    fail(key + ' must be non-empty text, at most ' + max + ' characters, without control characters');
  }
  return v.trim();
}
function selectList(v, key, allowed) {
  if (!Array.isArray(v) || !v.length || v.length > allowed.length || v.some(x => !allowed.includes(x)) || new Set(v).size !== v.length) {
    fail(key + ' must contain unique supported values: ' + allowed.join(', '));
  }
  return [...v].sort();
}
function validateBrief(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) fail('brief must be an object');
  const campaignId = str(raw.campaignId, 'campaignId', 48);
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(campaignId)) fail('campaignId must be a lowercase safe identifier');
  return {
    campaignId, product: str(raw.product, 'product', 28),
    audience: str(raw.audience, 'audience', 120),
    benefit: str(raw.benefit, 'benefit', 160),
    locales: selectList(raw.locales, 'locales', LOCALES),
    formats: selectList(raw.formats, 'formats', Object.keys(FORMATS))
  };
}
function briefSignature(brief) { return JSON.stringify(brief); }
function validateCopy(copy, locales) {
  if (!Array.isArray(copy) || copy.length !== locales.length) fail('provider copy must cover exactly the requested locales');
  const byLocale = {};
  for (const row of copy) {
    if (!row || !locales.includes(row.locale) || byLocale[row.locale]) fail('unexpected or duplicate copy locale');
    byLocale[row.locale] = { locale: row.locale, headline: str(row.headline, 'headline', 48), body: str(row.body, 'body', 84), cta: str(row.cta, 'cta', 22) };
  }
  return locales.map(locale => byLocale[locale]);
}
function demoCopy(brief) {
  return brief.locales.map(locale => ({ locale, ...DEMO_COPY[locale] }));
}
function xml(v) {
  return String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}
function wrap(text, max) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const chars = Array.from(word);
    while (chars.length > max) {
      if (line) { lines.push(line); line = ''; }
      lines.push(chars.splice(0, max).join(''));
    }
    const part = chars.join('');
    if (line && Array.from(line + ' ' + part).length > max) { lines.push(line); line = ''; }
    line += (line ? ' ' : '') + part;
  }
  if (line) lines.push(line);
  return lines;
}
function textLines(lines, x, y, step, size, color, weight) {
  return lines.map((line, i) => '<text x="' + x + '" y="' + (y + i * step) + '" font-size="' + size + '" fill="' + color + '" font-weight="' + weight + '">' + xml(line) + '</text>').join('');
}
function renderSvg(brief, copy, format, source) {
  const { width: w, height: h } = FORMATS[format];
  const wide = format === 'landscape';
  const story = format === 'story';
  const pad = wide ? 76 : 88;
  const brandY = story ? 155 : wide ? 90 : 140;
  const headlineY = story ? 630 : wide ? 205 : 375;
  const headlineSize = wide ? 45 : story ? 76 : 64;
  const headLines = wrap(copy.headline, wide ? 25 : 21);
  const bodyY = headlineY + (headLines.length - 1) * (headlineSize + 12) + (wide ? 62 : 90);
  const bodyLines = wrap(copy.body, wide ? 35 : 34);
  const ctaY = story ? 1510 : wide ? 527 : 860;
  const cx = wide ? 1010 : 870;
  const cy = story ? 335 : wide ? 310 : 120;
  const circle = wide ? 198 : story ? 210 : 190;
  const ctaW = wide ? 330 : 490;
  const footerY = h - (wide ? 26 : 70);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + xml(brief.product + ' - ' + copy.headline) + '">' +
  '<title>' + xml(brief.product + ' • ' + copy.locale) + '</title><defs><linearGradient id="bg" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#18182e"/><stop offset="1" stop-color="#342052"/></linearGradient><linearGradient id="orb" x1="0" x2="1" y1="0" y2="1"><stop stop-color="#b8a2ff"/><stop offset="1" stop-color="#8156d8"/></linearGradient></defs>' +
  '<rect width="100%" height="100%" fill="url(#bg)"/><circle cx="' + cx + '" cy="' + cy + '" r="' + (circle + 30) + '" fill="none" stroke="#dacbff" stroke-opacity=".15" stroke-width="2"/><circle cx="' + cx + '" cy="' + cy + '" r="' + circle + '" fill="url(#orb)" opacity=".8"/><circle cx="' + (cx + 45) + '" cy="' + (cy - 60) + '" r="' + Math.round(circle*.35) + '" fill="#f2d18a"/><path d="M' + (cx-circle-38) + ' ' + (cy+21) + ' Q' + cx + ' ' + (cy-circle-65) + ' ' + (cx+circle+20) + ' ' + (cy+30) + '" fill="none" stroke="#f8e6b2" stroke-width="3" opacity=".8"/>' +
  '<g font-family="system-ui, DejaVu Sans, sans-serif"><text x="' + pad + '" y="' + brandY + '" font-size="' + (wide ? 30 : 38) + '" fill="#f2d18a" font-weight="700">' + xml(brief.product) + '</text><text x="' + pad + '" y="' + (brandY+43) + '" font-size="18" fill="#c8b7ef" letter-spacing="3">CREATIVE STUDIO</text>' +
  textLines(headLines, pad, headlineY, headlineSize+12, headlineSize, '#ffffff', 800) +
  textLines(bodyLines, pad, bodyY, wide ? 28 : 42, wide ? 23 : 32, '#e1d7f0', 400) +
  '<rect x="' + pad + '" y="' + (ctaY-52) + '" width="' + ctaW + '" height="' + (wide ? 70 : 85) + '" rx="38" fill="#f2d18a"/><text x="' + (pad + ctaW/2) + '" y="' + (ctaY + (wide ? -9 : 2)) + '" font-size="' + (wide ? 23 : 32) + '" text-anchor="middle" fill="#211935" font-weight="750">' + xml(copy.cta) + ' →</text><text x="' + pad + '" y="' + footerY + '" font-size="17" fill="#b9aaca">' + xml((source === 'ai' ? 'AI DRAFT' : 'DEMO TEMPLATE') + '  /  ' + copy.locale.toUpperCase() + '  /  ' + w + '×' + h) + '</text></g></svg>';
}
function generateAssets(brief, copy, source) {
  const rows = validateCopy(copy, brief.locales);
  return rows.flatMap(row => brief.formats.map(format => ({
    id: brief.campaignId + '--' + row.locale + '--' + format,
    locale: row.locale, format, ...FORMATS[format], source,
    copy: { headline: row.headline, body: row.body, cta: row.cta },
    svg: renderSvg(brief, row, format, source)
  })));
}
function classifyBatch(events) {
  if (!Array.isArray(events) || !events.length || events.length > 100) fail('input must be a non-empty array of at most 100 briefs');
  const seen = new Map();
  return events.map((raw, index) => {
    try {
      const brief = validateBrief(raw);
      const signature = briefSignature(brief);
      const prior = seen.get(brief.campaignId);
      if (prior === signature) return { index, campaignId: brief.campaignId, status: 'duplicate' };
      if (prior) return { index, campaignId: brief.campaignId, status: 'conflict', error: 'campaignId reused with a different brief' };
      seen.set(brief.campaignId, signature);
      return { index, campaignId: brief.campaignId, status: 'accepted', brief };
    } catch (error) { return { index, status: 'invalid', error: error.message }; }
  });
}
function demoBatch(events) {
  return classifyBatch(events).map(result => result.status !== 'accepted' ? result : {
    index: result.index, campaignId: result.campaignId, status: result.status,
    assets: generateAssets(result.brief, demoCopy(result.brief), 'demo')
  });
}
export { FORMATS, LOCALES, validateBrief, validateCopy, briefSignature, demoCopy, xml, wrap, renderSvg, generateAssets, classifyBatch, demoBatch };
