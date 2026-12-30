// Two rules for axe-core. Call once, before axe.run():
//
//   import axe from "axe-core";
//   import { Xiangliu } from "wrong-voice/xiangliu";
//   import { addRules } from "wrong-voice/axe";
//   addRules(axe, await Xiangliu.fromUrl("/path/to/wrong-voice/model/"));
import { check, languageName } from "./wrong-voice.js";

export function addRules(axe, model) {
  let last;
  const report = (document) => (last?.document === document && last.html === document.documentElement.outerHTML.length ? last.report : (last = { document, html: document.documentElement.outerHTML.length, report: check(document, model) }).report);
  axe.configure({
    checks: [
      {
        id: "page-language-true",
        evaluate(node) {
          const { page } = report(node.ownerDocument);
          if (!page.voice || page.missing) return undefined;
          this.data({ declared: page.declared, writtenIn: page.wrong ? languageName(page.voice) : "" });
          return !page.wrong;
        },
        metadata: { impact: "serious", messages: { pass: "The page is in the language it declares", fail: 'The page declares "${data.declared}" but is written in ${data.writtenIn}', incomplete: "There is too little text to tell the page's language" } },
      },
      {
        id: "parts-language-true",
        evaluate(node) {
          const parts = report(node.ownerDocument).parts.filter((part) => part.voice !== part.declaredVoice);
          if (!parts.length) return true;
          this.data({ languages: [...new Set(parts.map((part) => languageName(part.voice)))].join(", ") });
          this.relatedNodes(parts.map((part) => part.element));
          return undefined;
        },
        metadata: { impact: "moderate", messages: { pass: "No passage is in a language other than the one declared", fail: "", incomplete: "Some passages are in ${data.languages} with no lang of their own" } },
      },
    ],
    rules: [
      { id: "page-language-true", selector: "html[lang]", any: ["page-language-true"], tags: ["cat.language", "wcag2a", "wcag311"], metadata: { description: "Ensures the page is written in the language it declares", help: "The page's lang must be the language it is written in", helpUrl: "https://flintglade.com/wrong-voice/" } },
      { id: "parts-language-true", selector: "html", any: ["parts-language-true"], tags: ["cat.language", "wcag2aa", "wcag312"], metadata: { description: "Finds passages in another language that have no lang of their own", help: "Passages in another language must have their own lang", helpUrl: "https://flintglade.com/wrong-voice/" } },
    ],
  });
}
