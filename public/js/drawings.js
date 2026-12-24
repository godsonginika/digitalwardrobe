/* Simple drawings for an item that has no photo. */
window.W = {};
{
const svg = (w, h, body) => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const dark = (d, o = .13) => `<path d="${d}" fill="#000" opacity="${o}"/>`;
const line = (d, c = '#0004', w = 2) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;

const teeD = 'M108 26Q150 58 192 26L240 48Q262 62 284 126L238 146L224 120Q226 200 228 284Q150 294 72 284Q74 200 76 120L62 146L16 126Q38 62 60 48Z';
const longD = 'M108 26Q150 50 192 26L236 46Q256 58 262 100L284 256L246 264L224 128Q226 210 228 282Q150 292 72 282Q74 210 76 128L54 264L16 256L38 100Q44 58 64 46Z';
const tee = (c, extra = '') => svg(300, 300, `<path d="${teeD}" fill="${c}"/>${dark('M224 120Q226 200 228 284Q196 289 170 290Q206 230 206 96Z')}${dark('M76 120L62 146L16 126L20 114L64 132Z', .1)}${line('M108 26Q150 58 192 26M100 30Q150 74 200 30')}${extra}`);
const legD = 'M66 8H234Q246 120 250 392H174L150 128L126 392H50Q54 120 66 8Z';
const trousers = c => svg(300, 400, `<path d="${legD}" fill="${c}"/>${dark('M234 8Q246 120 250 392H222Q222 160 204 8ZM150 128L126 392H108Q126 230 140 90Z')}${line('M65 30H235M150 30V128M88 32Q86 62 68 72M212 32Q214 62 233 72M92 90L88 388M208 90L212 388')}`);
const pair = shoe => svg(300, 120, `<g transform="translate(146 8) scale(-1 1)">${shoe}</g><g transform="translate(154 8)">${shoe}</g>`);
const upper = 'M8 86L11 26Q13 16 26 17L46 17Q54 38 80 50L112 60Q132 68 134 86Z';
const sneaker = (c, sole, tab) => pair(`<path d="${upper}" fill="${c}"/><path d="M8 86L11 26Q13 16 26 17L32 17Q38 50 28 86Z" fill="${tab}"/>${dark('M96 55L112 60Q132 68 134 86H98Q112 72 96 55Z', .08)}${line('M50 36L64 28M58 44L72 36M68 50L82 42', '#0007', 3)}<path d="M4 84H137Q140 104 126 104H14Q2 104 4 84Z" fill="${sole}"/>${line('M6 94H136', '#0003')}`);
W.draw = { top: c => tee(c), bottom: c => trousers(c), shoes: (c, accent) => sneaker(c, '#e9e7e1', accent) };
}
