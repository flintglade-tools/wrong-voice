import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { checkHtml } from "../src/node.js";

const ES = "La biblioteca permanecerá cerrada el lunes por el día festivo y abrirá de nuevo el martes por la mañana.";
const EN = "The library will be closed on Monday for the holiday and will open again on Tuesday morning.";
const EN2 = "Children can still return their books in the box outside the front door at any time of day.";
const found = (html) => {
  const { page, parts, maybe, names } = checkHtml(html);
  return { wrong: page.wrong, page: page.voice, parts: parts.map((p) => [p.declaredVoice, p.voice, p.attribute]), maybe: maybe.length, names: names.map((n) => n.voice) };
};
const nothing = { wrong: false, parts: [], maybe: 0, names: [] };

test("a page in the language it declares", () => {
  assert.deepEqual(found(`<html lang="en-US"><p>${EN}</p></html>`), { ...nothing, page: "en" });
  assert.deepEqual(found(`<html lang="es-MX"><p>${ES}</p></html>`), { ...nothing, page: "es" });
});

test("a Spanish page that says it's English", () => {
  const report = found(`<html lang="en"><p>${ES}</p></html>`);
  assert.equal(report.wrong, true);
  assert.equal(report.page, "es");
});

test("a Spanish notice on an English page, with and without its own lang", () => {
  assert.deepEqual(found(`<html lang="en"><p>${EN}</p><p>${EN2}</p><p>${ES}</p></html>`).parts, [["en", "es", null]]);
  assert.deepEqual(found(`<html lang="en"><p>${EN}</p><p>${EN2}</p><p lang="es">${ES}</p></html>`).parts, []);
});

test("a picture described in another language", () => {
  assert.deepEqual(found(`<html lang="en"><p>${EN}</p><p>${EN2}</p><img alt="${ES}"></html>`).parts, [["en", "es", "alt"]]);
});

test("other alphabets need only a few letters", () => {
  assert.deepEqual(found(`<html lang="en"><p>${EN}</p><p>${EN2}</p><p>请在这里申请许可证</p></html>`).parts, [["en", "zh", null]]);
});

test("a language menu is reported apart from the text", () => {
  const report = found(`<html lang="en"><p>${EN}</p><a>Español</a> <a>Tiếng Việt</a> <a lang="ko">한국어</a></html>`);
  assert.deepEqual(report.names, ["es", "vi"]);
  assert.deepEqual(report.parts, []);
});

test("names, code, hidden text, file lists and filler are left alone", () => {
  const html = [
    "<p>García Hernández, Guadalupe Rodríguez, José Martínez</p>",
    "<pre>const respuesta = await buscar(biblioteca, permiso, ciudad, municipio, oficina);</pre>",
    `<p hidden>${ES}</p>`,
    `<p aria-hidden="true">${ES}</p>`,
    "<p>2026-11-18-town-minutes.pdf Size: 121 KB 2026-10-21-town-minutes.pdf Size: 71 KB</p>",
    "<p>Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore.</p>",
  ].join("");
  assert.deepEqual(found(`<html lang="en"><p>${EN}</p>${html}</html>`).parts, []);
});

test("a missing or undetermined lang is missing, not wrong", () => {
  for (const tag of ["", ' lang=""', ' lang="und"', ' lang="zxx"']) {
    const { page } = checkHtml(`<html${tag}><p>${ES}</p></html>`);
    assert.deepEqual([page.missing, page.wrong, page.voice], [true, false, "es"], tag);
  }
});

test("the command", () => {
  const bin = fileURLToPath(new URL("../bin/wrong-voice.js", import.meta.url));
  const run = (input, ...args) => spawnSync(process.execPath, [bin, ...args, "-"], { input, encoding: "utf8" });
  assert.equal(run(`<html lang="en"><p>${EN}</p></html>`).status, 0);
  const wrong = run(`<html lang="en"><p>${ES}</p></html>`, "--json");
  assert.equal(wrong.status, 1);
  assert.equal(JSON.parse(wrong.stdout).page.voice, "es");
  assert.match(execFileSync(process.execPath, [bin, "--help"], { encoding: "utf8" }), /--sitemap/);
});
