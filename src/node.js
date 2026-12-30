// Loads the model and parses HTML in Node.
import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { Xiangliu } from "./xiangliu.js";
import { check } from "./wrong-voice.js";

let model;
export function loadModel() {
  const file = (name) => readFileSync(new URL(`../model/${name}`, import.meta.url));
  return (model ??= new Xiangliu(JSON.parse(file("config.json")), file("model.safetensors")));
}

export function parse(html) {
  if (!/<html[\s>]/i.test(html)) html = `<html>${/<(head|body)[\s>]/i.test(html) ? html : `<body>${html}</body>`}</html>`;
  return parseHTML(html).document;
}

export const checkHtml = (html, options) => check(parse(html), loadModel(), options);
