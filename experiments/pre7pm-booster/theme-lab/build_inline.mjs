// build_inline.mjs - themes_v3.css와 theme_engine_v3.js를 theme_lab_preview.html 안에 인라인으로 넣는다.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const read = (f) => readFileSync(join(here, f), "utf8");
const htmlPath = join(here, "theme_lab_preview.html");
let html = read("theme_lab_preview.html");
const css = read("themes_v3.css");
const js = read("theme_engine_v3.js");
if (js.includes("</script")) throw new Error("엔진에 </script 문자열이 있어 인라인할 수 없음");

html = html.replace(/(<style id="inline-themes">)[\s\S]*?(<\/style>)/, (_, a, b) => a + "\n" + css + "\n" + b);
html = html.replace(/(<script id="inline-engine">)[\s\S]*?(<\/script>)/, (_, a, b) => a + "\n" + js + "\n" + b);
writeFileSync(htmlPath, html);
console.log("인라인 완료:", htmlPath);
