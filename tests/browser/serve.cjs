// Supporto comune ai test nel browser: serve i file del repository via page.route (nessun server locale),
// cartella di uscita portabile (variabile OUT, altrimenti <tmp>/vaelmar-tests). Playwright 1.63.0.
const fs = require('fs'), path = require('path'), os = require('os');

const REPO = path.resolve(__dirname, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };

// Inoltra origin/** ai file sotto root (fuori da root → 404). extra(url) può rispondere a percorsi speciali.
function serve(target, origin, root, extra) {
  return target.route(`${origin}/**`, (r) => {
    const u = new URL(r.request().url());
    const special = extra?.(u);
    if (special) return r.fulfill(special);
    const f = path.join(root, decodeURIComponent(u.pathname));
    if (!f.startsWith(root) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return r.fulfill({ status: 404, body: 'nf' });
    r.fulfill({ status: 200, contentType: TYPES[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
  });
}
function outDir() {
  const d = process.env.OUT || path.join(os.tmpdir(), 'vaelmar-tests');
  fs.mkdirSync(d, { recursive: true });
  return d;
}
module.exports = { REPO, serve, outDir };
