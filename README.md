# Wrong Voice

Finds text on a web page that a screen reader will read in the wrong language's voice.

A screen reader picks its voice from the page's `lang` attribute. When a page says `lang="en"` and the words are Spanish, a blind visitor hears Spanish pronounced by an English voice. axe and Lighthouse check that the attribute is there and is a real language code. This checks that it matches the words.

Hear it, or check a page without installing anything: <https://flintglade.com/wrong-voice/>

## Check a page

Needs Node.js 20 or later. npm 12 asks for `--allow-git=root` before it runs anything from GitHub; older versions don't need it.

```console
$ npx --allow-git=root github:flintglade-tools/wrong-voice#v0.1.0 https://example.gov/espanol
https://example.gov/espanol
  The page is in Spanish and says lang="en". Use <html lang="es">.
  text tagged "en", written in Vietnamese: "Để được trợ giúp, vui lòng gọi số điện thoại này."
    main#content > p:nth-of-type(4)  →  lang="vi"
```

Give it any number of addresses or HTML files, `-` for standard input, or a site's list of pages:

```sh
npx --allow-git=root github:flintglade-tools/wrong-voice#v0.1.0 --sitemap https://example.gov/sitemap.xml --max 200
```

`--maybe` adds short passages worth a look, and tagged phrases too short to tell. `--json` prints one JSON object per page. The exit code is 0 when nothing is wrong, 1 when something is, and 2 when a page couldn't be read.

The command reads the HTML a server sends. For pages built in the browser, use the axe rules or the function below.

## In GitHub Actions

```yaml
- uses: flintglade-tools/wrong-voice@v0.1.0
  with:
    pages: |
      https://example.gov/
      https://example.gov/espanol
```

Or give it a `sitemap`, with `max` for the most pages to take from it.

## With axe-core

```js
import axe from "axe-core";
import { Xiangliu } from "wrong-voice/xiangliu";
import { addRules } from "wrong-voice/axe";

addRules(axe, await Xiangliu.fromUrl("/wrong-voice/model/")); // wherever you serve this package's model folder
const results = await axe.run();
```

| Rule | WCAG | Result |
| --- | --- | --- |
| `page-language-true` | 3.1.1 Language of Page, A | Violation when the page is written in another language than it declares |
| `parts-language-true` | 3.1.2 Language of Parts, AA | "Needs review", with each passage listed |

## In your own code

```js
import { check } from "wrong-voice";
import { Xiangliu } from "wrong-voice/xiangliu";

const report = check(document, await Xiangliu.fromUrl("/wrong-voice/model/"));
report.page;  // { declared: "en", voice: "es", wrong: true, … }
report.parts; // [{ declared: "en", voice: "vi", text: "Để được…", element, … }]
report.maybe; // short passages worth a look
report.tagged; // each element with its own lang: right is true, false, or null when it's too short to tell
report.names; // links such as "Español" with no lang of their own
```

In Node, `checkHtml(html)` from `wrong-voice/node` loads the model and parses the page for you.

## What it can and can't tell

- It knows 284 languages and reports the ones that common screen reader voices speak.
- It decides from about 30 letters up, or a few letters in another alphabet. Shorter phrases go in the `maybe` list, or it says they're too short to tell.
- Dialects and close relatives that share a voice count as one language, so `es-MX` and `es-ES` never clash. Norwegian and Danish, or Spanish and Galician, need a long passage before it calls one wrong.
- It reads `alt`, `aria-label`, `placeholder` and hidden labels. It skips code, other hidden text, lists of names and lorem ipsum.
- On the W3C's test cases for [the page](https://www.w3.org/WAI/standards-guidelines/act/rules/ucwvc8/proposed/) and [parts of it](https://www.w3.org/WAI/standards-guidelines/act/rules/off6ek/proposed/), it raises no false alarm. Of the 9 pages that should fail, it fails 2 and answers "too short to tell" on 7, which hold a phrase or two. `node scripts/act-report.js` makes the report.
- PDFs keep their language inside the file. It doesn't read them.

Nothing is sent anywhere: the language model is a 4.8 MB file in this package, and it runs on your machine.

## License

MIT. The language detector is [Xiangliu](https://huggingface.co/DraconiticLabs/xiangliu); the text it learned from is credited in [`model/NOTICE.md`](model/NOTICE.md).
