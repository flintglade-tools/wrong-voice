// Runs the checker on the W3C's test cases for the two language rules and writes an EARL report:
//   node scripts/act-report.js > act-report.json
import { readFileSync } from "node:fs";
import { checkHtml } from "../src/node.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const { testcases } = await (await fetch("https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases.json")).json();

const verdict = (right) => ({ true: "passed", false: "failed", null: "cantTell" })[right];
const RULES = {
  // HTML page lang attribute matches default language
  ucwvc8: ({ page }) => {
    if (page.missing) return ["inapplicable"];
    return [verdict(page.wrong ? false : page.voice === page.declaredVoice ? true : null)];
  },
  // HTML element language subtag matches language
  off6ek: ({ tagged }) => (tagged.length ? tagged.map(({ right }) => verdict(right)) : ["inapplicable"]),
};
const TEST = {
  ucwvc8: { title: "page-language-true", isPartOf: ["WCAG2:language-of-page"] },
  off6ek: { title: "parts-language-true", isPartOf: ["WCAG2:language-of-parts"] },
};

const graph = [];
for (const { ruleId, url } of testcases) {
  if (!(ruleId in RULES)) continue;
  const report = checkHtml(await (await fetch(url)).text());
  graph.push({
    "@type": "TestSubject",
    source: url,
    assertions: RULES[ruleId](report).map((outcome) => ({ "@type": "Assertion", result: { outcome: `earl:${outcome}` }, test: TEST[ruleId] })),
  });
}
graph.push({ "@type": "Assertor", name: "Wrong Voice", release: { revision: version } });
console.log(JSON.stringify({ "@context": "https://act-rules.github.io/earl-context.json", "@graph": graph }, null, 1));
