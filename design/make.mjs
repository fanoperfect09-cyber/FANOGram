import fs from "node:fs";
const rd = (f) => fs.readFileSync(f, "utf8").replace(/<\?xml.*?\?>/, "");
const logos = [["A", "Aurore", "Violet → bleu → cyan, étincelles. Moderne et énergique.", "logo-a.svg"], ["B", "Duo", "Deux bulles orange-rose et bleu sur nuit. Jeune et social.", "logo-b.svg"], ["C", "Or", "F doré sur nuit, anneau lumineux. Premium et rassurant.", "logo-c.svg"]];
const bgs = [["1", "Aurore", "Dégradé violet-bleu avec lueurs roses et cyan", "bg-1.svg", true], ["2", "Nuit dorée", "Nuit profonde, points lumineux, halo cyan", "bg-2.svg", true], ["3", "Bulles", "Clair, motif de bulles de discussion", "bg-3.svg", false]];
const card = (logo) => logo;
let html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FANOGram — choisir le logo et le fond</title>
<style>body{margin:0;font-family:system-ui,Segoe UI,Arial;background:#f4f5f9;color:#16202e}h1{font-size:22px;margin:22px 16px 4px}h2{font-size:17px;margin:26px 16px 10px}p.sub{margin:0 16px;color:#5a6577}
.row{display:flex;flex-wrap:wrap;gap:16px;padding:0 16px}.card{background:#fff;border-radius:16px;box-shadow:0 2px 10px #0001;padding:14px;width:250px}.card h3{margin:10px 0 2px;font-size:16px}.card small{color:#5a6577}
.logo svg{width:100%;height:auto;display:block;border-radius:22%}.sizes{display:flex;gap:10px;align-items:end;margin-top:10px}.sizes svg{display:block;border-radius:22%}
.phone{width:200px;height:355px;border-radius:22px;overflow:hidden;position:relative;margin:auto;box-shadow:0 0 0 6px #222}.phone svg.bg{position:absolute;inset:0;width:100%;height:100%}
.login{position:absolute;left:14px;right:14px;top:60px;border-radius:16px;padding:14px 12px;text-align:center;font-size:11px}.login b{display:block;font-size:15px;margin:6px 0 4px}.login .in{height:22px;border-radius:7px;margin:8px 0}.login .bt{height:24px;border-radius:7px;background:#2a6df4}
.dark .login{background:rgba(15,20,40,.72);color:#fff;backdrop-filter:blur(8px)}.dark .in{background:rgba(255,255,255,.12)}.light .login{background:rgba(255,255,255,.85);color:#16202e}.light .in{background:#e9eef7}
.lg{width:54px;height:54px;margin:auto}</style></head><body>
<h1>FANOGram — choisissez votre logo et votre fond</h1><p class="sub">Dites-moi simplement : « Logo B, fond 1 » (vous pouvez mélanger).</p><h2>Logos</h2><div class="row">`;
for (const [k, n, d, f] of logos) html += `<div class="card"><div class="logo">${rd(f)}</div><div class="sizes"><span style="width:64px">${rd(f)}</span><span style="width:40px">${rd(f)}</span><span style="width:24px">${rd(f)}</span></div><h3>Logo ${k} — ${n}</h3><small>${d}</small></div>`;
html += `</div><h2>Fonds de l'application (écran de connexion)</h2><div class="row">`;
for (const [k, n, d, f, dark] of bgs) { const lg = rd(logos[0][3]); html += `<div class="card"><div class="phone ${dark ? "dark" : "light"}">${rd(f).replace("<svg ", '<svg class="bg" ')}<div class="login"><div class="lg">${lg}</div><b>FANOGram</b><span style="opacity:.7">Connectez-vous</span><div class="in"></div><div class="bt"></div></div></div><h3>Fond ${k} — ${n}</h3><small>${d}</small></div>`; }
html += `</div><p class="sub" style="margin:22px 16px">Les fonds de discussion (derrière les messages) seront plus discrets que ceux-ci, pour que le texte reste lisible.</p></body></html>`;
fs.writeFileSync("apercu-logos-fonds.html", html);
console.log(html.length);
