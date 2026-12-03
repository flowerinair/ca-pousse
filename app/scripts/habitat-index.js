// Builds dist/data/habitat/index.json from the downloaded département metadata files.
const fs = require('fs');
const dir = process.argv[2] || 'dist/data/habitat';
fs.mkdirSync(dir, { recursive: true });
const list = fs
  .readdirSync(dir)
  .filter((f) => /^D[0-9AB]{3}\.json$/.test(f))
  .map((f) => {
    const m = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'));
    return { id: f.replace('.json', ''), departement: m.departement, nom: m.nom, corners: m.corners };
  });
fs.writeFileSync(`${dir}/index.json`, JSON.stringify(list));
console.log(`${list.length} département(s)`);
