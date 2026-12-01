const fs = require("fs");
const path = require("path");

const root = __dirname;
const output = path.join(root, "dist");
const publicFiles = ["index.html", "game.js", "style.css"];

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const file of publicFiles) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}

console.log(`Built Cloudflare Pages site in ${output}`);