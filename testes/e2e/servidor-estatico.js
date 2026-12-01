// Servidor dos arquivos do build (pasta out/) para os testes, com as mesmas regras do vercel.json
// que importam aqui: /p/<endereço> abre a página do portfólio (/perfil/) sem mudar o endereço.
// Uso: node testes/e2e/servidor-estatico.js <pasta> <porta>
const http = require("http");
const fs = require("fs");
const path = require("path");
const [, , pasta = "out", porta = "3100"] = process.argv;
const raiz = path.resolve(pasta);
const tipos = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".txt": "text/plain; charset=utf-8", ".woff2": "font/woff2", ".xml": "application/xml" };
const regras = JSON.parse(fs.readFileSync(path.join(__dirname, "../../vercel.json"), "utf8")).rewrites ?? [];

function reescrever(caminho) {
  for (const r of regras) {
    const re = new RegExp("^" + r.source.replace(/:[a-z]+/gi, "[^/]+") + "$");
    if (re.test(caminho)) return r.destination;
  }
  return caminho;
}

http
  .createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    let caminho = decodeURIComponent(url.pathname);
    // Como o trailingSlash do Next na Vercel: /p/ana vira /p/ana/.
    if (!path.extname(caminho) && !caminho.endsWith("/")) {
      res.writeHead(308, { location: caminho + "/" + url.search });
      return res.end();
    }
    caminho = reescrever(caminho);
    let arquivo = path.join(raiz, caminho);
    if (!arquivo.startsWith(raiz)) return res.writeHead(403).end();
    if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory()) arquivo = path.join(arquivo, "index.html");
    if (!fs.existsSync(arquivo)) {
      res.writeHead(404, { "content-type": tipos[".html"] });
      return fs.createReadStream(path.join(raiz, "404.html")).pipe(res);
    }
    res.writeHead(200, { "content-type": tipos[path.extname(arquivo)] ?? "application/octet-stream" });
    fs.createReadStream(arquivo).pipe(res);
  })
  .listen(Number(porta));
