// Reads `doppler secrets download --format json` on stdin and writes JSON for `wrangler secret bulk`,
// keeping only the key names given as arguments (the secrets this Worker reads) and dropping empty
// values. Never prints values; only key names go to stderr. Run by `npm run secrets:doppler`.
const keep = new Set(process.argv.slice(2));
let raw = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  const all = JSON.parse(raw);
  const out = Object.fromEntries(Object.entries(all).filter(([k, v]) => keep.has(k) && v !== ''));
  process.stderr.write(
    `pushing ${Object.keys(out).length} secrets: ${Object.keys(out).sort().join(', ')}\n`,
  );
  process.stdout.write(JSON.stringify(out));
});
