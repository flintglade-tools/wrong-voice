#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { checkHtml } from "../src/node.js";
import { languageName, selectorFor } from "../src/wrong-voice.js";

const HELP = `wrong-voice <address or file>...   checks each page's language tags against its words

  --sitemap <address>   check the pages a sitemap lists
  --max <n>             stop after this many pages from a sitemap (100)
  --maybe               also list short passages worth a look, or too short to tell
  --json                one JSON object per page
  -                     read HTML from standard input

Exit code: 0 nothing wrong, 1 text tagged with the wrong language, 2 a page could not be read.`;

const args = process.argv.slice(2);
const flag = (name) => args.includes(name) && Boolean(args.splice(args.indexOf(name), 1));
const value = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined);
const json = flag("--json");
const withMaybe = flag("--maybe");
const max = Number(value("--max") ?? 100);
const sitemap = value("--sitemap");
const help = flag("--help") || flag("-h");
if (help || (!args.length && !sitemap)) {
  console.log(HELP);
  process.exit(help ? 0 : 2);
}

const AGENT = "Mozilla/5.0 (compatible; WrongVoice/0.1; +https://flintglade.com/wrong-voice/)";
async function load(target) {
  if (target === "-") return readFileSync(0, "utf8");
  if (!/^https?:\/\//.test(target)) return readFileSync(target, "utf8");
  const response = await fetch(target, { headers: { "user-agent": AGENT, accept: "text/html,*/*;q=0.1" }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
async function listed(address, left = max) {
  const xml = await load(address);
  const found = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]\s]+)/g)].map((match) => match[1].replaceAll("&amp;", "&"));
  if (!/<sitemapindex/.test(xml)) return found.slice(0, left);
  const pages = [];
  for (const child of found) {
    if (pages.length >= left) break;
    pages.push(...(await listed(child, left - pages.length)));
  }
  return pages;
}

const quote = (text) => `"${text.length > 140 ? `${text.slice(0, 140)}…` : text}"`;
let code = 0;
const targets = [...args, ...(sitemap ? await listed(sitemap) : [])];
for (const target of targets) {
  let report;
  try {
    report = checkHtml(await load(target));
  } catch (error) {
    console.error(`${target}: ${error.message}`);
    code = 2;
    continue;
  }
  const { page, names } = report;
  const plain = (part) => ({ declared: part.declared, writtenIn: part.voice, selector: selectorFor(part.element), attribute: part.attribute, text: part.text });
  const parts = report.parts.filter((part) => part.voice !== part.declaredVoice);
  const wrong = page.wrong || parts.length > 0;
  if (wrong && code === 0) code = 1;
  if (json) {
    console.log(JSON.stringify({ target, wrong, page, parts: parts.map(plain), maybe: report.maybe.map(plain), names: names.map(({ text, voice }) => ({ text, voice })) }));
    continue;
  }
  if (page.wrong) console.log(`${target}\n  The page is in ${languageName(page.voice)} and says lang="${page.declared}". Use <html lang="${page.voice}">.`);
  else if (page.missing && page.voice) console.log(`${target}\n  No language on <html>. The page is in ${languageName(page.voice)}. Use <html lang="${page.voice}">.`);
  else console.log(`${target}\n  ${page.voice ? `The page is in ${languageName(page.voice)}, as it says.` : "Too little text to tell the page's language. It may be built by JavaScript."}`);
  const list = (items) => items.forEach((part) => console.log(`  ${part.attribute ?? "text"} tagged "${part.declared}", written in ${languageName(part.voice)}: ${quote(part.text)}\n    ${selectorFor(part.element)}  →  lang="${part.voice}"`));
  list(parts);
  if (withMaybe) {
    if (report.maybe.length) console.log("  Worth a look:");
    list(report.maybe);
    for (const { element, declared, right } of report.tagged) if (right === null) console.log(`  Too short to tell, tagged "${declared}": ${quote(element.textContent.replace(/\s+/g, " ").trim())}`);
  }
}
process.exitCode = code;
