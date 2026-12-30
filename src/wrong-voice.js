// Finds text that a screen reader will say in the wrong language's voice: the language a page or a
// part of it declares (lang) is not the language it is written in. WCAG 3.1.1 and 3.1.2.
//
//   const report = check(document, model);   // model: a Xiangliu instance
//
// Works on a live document, on DOMParser output and on linkedom's.

/** Languages one voice covers, or that short text cannot tell apart. First code names the group. */
const SAME_VOICE = [
  ["es", "ast", "ext", "lad", "cbk", "arn", "an"],
  ["zh", "cmn", "yue", "nan", "hak", "wuu", "lzh", "gan"],
  ["no", "nb", "nn"],
  ["id", "ms", "min", "bjn", "zsm"],
  ["hr", "sr", "bs", "sh", "cnr"],
  ["ar", "arz", "ary", "apc", "acm"],
  ["fa", "prs", "tg"],
  ["en", "enm", "sco"],
  ["de", "nds", "swg", "gsw", "bar", "pdc"],
  ["it", "lij", "vec", "scn", "lmo", "nap", "pms", "sc", "co"],
  ["ht", "gcf", "mfe"],
  ["fil", "tl", "bik", "bcl"],
  ["ku", "ckb", "sdh"],
  ["pa", "lah", "pnb"],
];
const GROUP = new Map(SAME_VOICE.flatMap((codes) => codes.map((code) => [code, codes[0]])));

/** Neighbours a long passage can still be mistaken between. These need much more text. */
const NEIGHBOURS = [["da", "no", "sv"], ["cs", "sk"], ["es", "gl", "pt", "ca", "oc", "it"], ["ru", "uk", "be", "bg", "mk"], ["fr", "oc", "ht"], ["nl", "af"], ["hi", "mr", "ne", "mai", "bho", "mag"], ["hr", "sl", "mk"], ["ga", "gd"], ["tr", "az"], ["zu", "xh"], ["fil", "ceb", "ilo", "war", "pag", "pam"]];

/** Languages worth telling someone about: living, and spoken by at least one common speech engine. */
const SPOKEN = new Set(
  "af sq am ar hy as az eu be bn bs bg my ca zh hr cs da nl en et fil fi fr gl ka de el gn gu ht ha haw he hi hu is ig id ga it ja jv kn kk km rw ko ku ky lo lv lt lb mk mg ml mt mi mr mn ne no or om pa ps fa pl pt qu ro ru gd si sk sl so es su sw sv ta tt te th ti tr tk uk ur ug uz vi cy xh yi yo zu ceb ilo sm to ny sn st".split(" "),
);

const SKIP = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "CODE", "PRE", "KBD", "SAMP", "VAR", "MATH", "SVG", "IFRAME", "OBJECT", "TEXTAREA", "HEAD", "TITLE", "AUDIO", "VIDEO", "CANVAS"]);
const INLINE = new Set("A ABBR B BDI BDO CITE DATA DEL DFN EM FONT I INS LABEL MARK Q S SMALL SPAN STRONG SUB SUP TIME U WBR".split(" "));
const SPOKEN_ATTRIBUTES = ["alt", "aria-label", "placeholder", "aria-labelledby"];

const SCRIPTS = [
  ["Latn", /\p{Script=Latin}/u], ["Cyrl", /\p{Script=Cyrillic}/u], ["Arab", /\p{Script=Arabic}/u],
  ["Kana", /[\p{Script=Hiragana}\p{Script=Katakana}]/u], ["Hang", /\p{Script=Hangul}/u], ["Hani", /\p{Script=Han}/u],
  ["Grek", /\p{Script=Greek}/u], ["Hebr", /\p{Script=Hebrew}/u], ["Deva", /\p{Script=Devanagari}/u],
  ["Beng", /\p{Script=Bengali}/u], ["Guru", /\p{Script=Gurmukhi}/u], ["Gujr", /\p{Script=Gujarati}/u],
  ["Taml", /\p{Script=Tamil}/u], ["Telu", /\p{Script=Telugu}/u], ["Knda", /\p{Script=Kannada}/u],
  ["Mlym", /\p{Script=Malayalam}/u], ["Thai", /\p{Script=Thai}/u], ["Laoo", /\p{Script=Lao}/u],
  ["Khmr", /\p{Script=Khmer}/u], ["Mymr", /\p{Script=Myanmar}/u], ["Ethi", /\p{Script=Ethiopic}/u],
  ["Armn", /\p{Script=Armenian}/u], ["Geor", /\p{Script=Georgian}/u], ["Sinh", /\p{Script=Sinhala}/u],
];
const WRITES = { Jpan: ["Kana", "Hani"], Kore: ["Hang", "Hani"], Hans: ["Hani"], Hant: ["Hani"] };

/** Every language's name for itself, as menus write it: "español" -> "es", "tiếng việt" -> "vi". */
const OWN_NAMES = new Map(
  "es zh vi ko ru ar fr ht fil pt pl de it ja so am fa uk hi ur ne pa bn gu ta te th lo km my tr he el nl sv no da fi cs sk hu ro bg hr sr sq ka hy sw yo ig ha om ti rw sm to mh haw hmn"
    .split(" ")
    .flatMap((code) => {
      try {
        return [[new Intl.DisplayNames([code], { type: "language", fallback: "none" }).of(code)?.toLowerCase(), code]];
      } catch {
        return [];
      }
    })
    .filter(([name]) => name)
    .concat([["简体中文", "zh"], ["繁體中文", "zh"], ["繁体中文", "zh"], ["中文", "zh"], ["kreyòl", "ht"], ["kreyòl ayisyen", "ht"], ["kreyol ayisyen", "ht"], ["tagalog", "fil"], ["hmoob", "hmn"], ["af-soomaali", "so"], ["soomaali", "so"], ["en español", "es"], ["espanol", "es"], ["castellano", "es"], ["عربى", "ar"], ["فارسی", "fa"], ["polski", "pl"], ["português", "pt"], ["português brasileiro", "pt"]]),
);

const ownName = (text) => OWN_NAMES.get(text.toLowerCase().replace(/[(（].*?[)）]/g, "").replace(/[^\p{L}\p{M}\s-]/gu, "").trim()) ?? null;

const LETTER = /\p{L}/gu;
const countLetters = (text) => (text.match(LETTER) || []).length;

/** The words in a text: no addresses, file names, sizes or codes, and "𝗯𝗼𝗹𝗱" letters made plain. */
const words = (text) => text.normalize("NFKC").replace(/\S*(?:\d|_|@|:\/\/|www\.|\.(?:pdf|docx?|xlsx?|com|org|gov|net)\b)\S*/gi, " ").replace(/\s+/g, " ").trim();

/** "en-US" -> "en", "spa" -> "es", "zh-Hant" -> "zh", "" or nonsense -> null. */
export function baseLanguage(tag) {
  const first = String(tag ?? "").trim().split(/[-_]/)[0];
  if (!/^[a-z]{2,3}$/i.test(first)) return null;
  try {
    return Intl.getCanonicalLocales(first)[0].split("-")[0];
  } catch {
    return null;
  }
}

/** The voice a language tag asks for; "undetermined", "several", "uncoded" and "no language" ask for none. */
export function voiceOf(tag) {
  const base = baseLanguage(tag);
  return base === null || ["und", "mul", "mis", "zxx"].includes(base) ? null : GROUP.get(base) ?? base;
}

export function languageName(voice, inLanguage = "en") {
  if (voice === "ht") return inLanguage === "en" ? "Haitian Creole" : new Intl.DisplayNames([inLanguage], { type: "language" }).of("ht");
  return new Intl.DisplayNames([inLanguage], { type: "language" }).of(voice);
}

function scriptsOf(tag) {
  try {
    const script = new Intl.Locale(tag).maximize().script;
    if (["hr"].includes(voiceOf(tag))) return ["Latn", "Cyrl"];
    return WRITES[script] ?? [script];
  } catch {
    return ["Latn"];
  }
}

function mainScript(text) {
  const counts = new Map();
  let total = 0;
  for (const letter of text.match(LETTER) || []) {
    const found = SCRIPTS.find(([, pattern]) => pattern.test(letter));
    if (!found) continue;
    total += 1;
    counts.set(found[0], (counts.get(found[0]) || 0) + 1);
  }
  const [script, count] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return { script, share: total ? count / total : 0 };
}

const hidden = (el) => el.hasAttribute?.("hidden") || el.getAttribute?.("aria-hidden") === "true" || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(el.getAttribute?.("style") || "");

/** Every run of text a screen reader would say, in page order, with the language in force there. */
/** A label kept in hidden text is read in the language of the element it labels. Visible labels are read where they stand. */
function hiddenLabel(document, element, isHidden) {
  const ids = element.getAttribute("aria-labelledby");
  if (!ids) return null;
  return ids.trim().split(/\s+/).map((id) => document.getElementById(id)).filter((label) => label && isHidden(label)).map((label) => label.textContent).join(" ");
}

export function textRuns(document, isHidden = hidden) {
  const root = document.documentElement;
  const rootTag = root.getAttribute("lang") ?? "";
  const runs = [];
  let open = null;
  const close = () => {
    if (open) {
      open.text = open.text.replace(/\s+/g, " ").trim();
      open.letters = countLetters(open.text);
      if (open.letters) runs.push(open);
    }
    open = null;
  };
  const add = (text, tag, owner, element) => {
    if (open && (open.tag !== tag || open.owner !== owner)) close();
    open ??= { text: "", tag, owner, element };
    open.text += text;
  };
  const walk = (node, tag, owner) => {
    for (const child of node.childNodes) {
      if (child.nodeType === 3) {
        if (child.nodeValue.trim()) add(child.nodeValue, tag, owner, node);
        else if (open) open.text += " ";
        continue;
      }
      if (child.nodeType !== 1) continue;
      const name = child.nodeName.toUpperCase();
      if (SKIP.has(name) || isHidden(child)) continue;
      const own = child.getAttribute("lang");
      const childTag = own === null ? tag : own;
      const childOwner = own === null ? owner : child;
      const inline = INLINE.has(name) && !ownName(child.textContent.slice(0, 60)); // a menu's links are separate
      if (!inline) close();
      for (const attribute of SPOKEN_ATTRIBUTES) {
        const value = attribute === "aria-labelledby" ? hiddenLabel(document, child, isHidden) : child.getAttribute(attribute);
        const letters = value ? countLetters(value) : 0;
        if (letters) runs.push({ text: value.replace(/\s+/g, " ").trim(), tag: childTag, owner: childOwner, element: child, attribute, letters });
      }
      if (name === "BR") add(" ", tag, owner, node);
      else walk(child, childTag, childOwner);
      if (!inline) close();
    }
  };
  walk(root, rootTag, root);
  close();
  return runs;
}

/** What a piece of text is written in: { voice, probability, of(voice) }, or null with too little to go on. */
const labelVoices = new WeakMap();
function read(model, text) {
  text = words(text);
  if (!labelVoices.has(model)) labelVoices.set(model, model.languages.map(({ code }) => voiceOf(code) ?? code));
  const labels = labelVoices.get(model);
  const probabilities = model.probabilities(text);
  if (!probabilities) return null;
  const voices = new Map();
  for (let i = 0; i < labels.length; i++) voices.set(labels[i], (voices.get(labels[i]) || 0) + probabilities[i]);
  const [voice, probability] = [...voices].sort((a, b) => b[1] - a[1])[0];
  return { voice, probability, of: (other) => voices.get(other) || 0 };
}

const LOREM = /\b(lorem ipsum|dolor sit amet|consectetu?er adipi)/i;
const neighbours = (a, b) => NEIGHBOURS.some((set) => set.includes(a) && set.includes(b));

/** Is this enough to say the text is in `reading.voice`, and not in `declared`? */
function sure(reading, whole, declared) {
  if (!reading || LOREM.test(whole) || !SPOKEN.has(reading.voice)) return false;
  const text = words(whole);
  const letters = countLetters(text);
  if (reading.voice === declared) return letters >= 12 && reading.probability >= 0.8;
  const { script, share } = mainScript(text);
  if (share > 0.7 && !scriptsOf(declared ?? "en").includes(script)) return letters >= (["Hani", "Kana", "Hang"].includes(script) ? 4 : 12) && reading.probability >= 0.6;
  if (declared && neighbours(reading.voice, declared)) return letters >= 200 && reading.probability >= 0.99;
  const list = text.match(/\p{L}[\p{L}\p{M}'’]*/gu) || [];
  const capitals = list.filter((word) => /^\p{Lu}/u.test(word)).length;
  const need = script === "Latn" && capitals / list.length > 0.75 ? 80 : 30; // could be a list of names
  return letters >= need && list.length >= 4 && reading.probability >= 0.97 && reading.of(declared) < 0.01;
}

/** Not enough to be sure, enough to ask somebody to look. */
function likely(reading, whole, declared) {
  if (!reading || !declared || LOREM.test(whole) || !SPOKEN.has(reading.voice) || reading.voice === declared) return false;
  const text = words(whole);
  const list = text.match(/\p{L}[\p{L}\p{M}'’]*/gu) || [];
  const capitals = list.filter((word) => /^\p{Lu}/u.test(word)).length;
  return mainScript(text).share > 0.9 && countLetters(text) >= 15 && list.length >= 3 && capitals / list.length <= 0.75 && reading.probability >= 0.85 && reading.of(declared) < 0.05 && !neighbours(reading.voice, declared);
}

/** Shortest selector that finds the element again. */
export function selectorFor(element) {
  const parts = [];
  for (let el = element; el && el.nodeType === 1 && parts.length < 5; el = el.parentElement) {
    const name = el.nodeName.toLowerCase();
    if (el.id && /^[A-Za-z][\w-]*$/.test(el.id)) {
      parts.unshift(`${name}#${el.id}`);
      break;
    }
    const twins = el.parentElement ? [...el.parentElement.children].filter((other) => other.nodeName === el.nodeName) : [el];
    parts.unshift(twins.length > 1 ? `${name}:nth-of-type(${twins.indexOf(el) + 1})` : name);
  }
  return parts.join(" > ");
}

/**
 * report.page   { declared, declaredVoice, voice, share, letters, wrong, missing, title, sample }
 * report.parts  [{ declared, declaredVoice, voice, text, letters, element, attribute, elements }]
 * report.maybe  short passages worth a look, in the same form
 * report.tagged [{ element, declared, right }], every element with its own lang; right is null when it's too short to tell
 * report.names  languages named in their own words ("Español", "中文") with no lang of their own
 */
export function check(document, model, { isHidden } = {}) {
  const root = document.documentElement;
  const declared = root.getAttribute("lang")?.trim() ?? "";
  const runs = textRuns(document, isHidden);
  const readings = new Map(); // menus repeat themselves
  for (const run of runs) {
    run.declaredVoice = voiceOf(run.tag);
    if (run.letters >= 4 && !readings.has(run.text)) readings.set(run.text, read(model, run.text));
    run.reading = readings.get(run.text) ?? null;
    run.name = ownName(run.text);
    run.sure = !run.name && sure(run.reading, run.text, run.declaredVoice);
  }

  // The page as a whole: the language most of the text under <html lang> is in.
  const own = runs.filter((run) => run.owner === root && !run.attribute);
  const byVoice = new Map();
  let known = 0;
  for (const run of own) {
    if (!run.sure) continue;
    known += run.letters;
    byVoice.set(run.reading.voice, (byVoice.get(run.reading.voice) || 0) + run.letters);
  }
  if (known === 0) {
    const text = own.map((run) => run.text).join(". ");
    const letters = countLetters(text);
    const reading = letters ? read(model, text) : null;
    if (sure(reading, text, voiceOf(declared))) {
      known = letters;
      byVoice.set(reading.voice, letters);
    }
  }
  const [voice, letters] = [...byVoice].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  const declaredVoice = voiceOf(declared);
  const page = {
    declared,
    declaredVoice,
    voice,
    letters,
    share: known ? letters / known : 0,
    title: (document.querySelector("title")?.textContent || "").replace(/\s+/g, " ").trim(),
    missing: declaredVoice === null,
    wrong: false,
  };
  // A sentence or two that shows it: the first good length, else the longest there is.
  const inVoice = own.filter((run) => run.sure && run.reading.voice === voice);
  page.sample = (inVoice.find((run) => run.letters >= 60 && run.letters <= 240) ?? inVoice.sort((a, b) => b.letters - a.letters)[0])?.text ?? "";
  page.wrong = voice !== null && declaredVoice !== null && voice !== declaredVoice && page.share >= 0.55 && letters >= 30;

  // Parts, judged against what they would inherit once the page itself is right.
  const pageVoice = page.wrong || page.missing ? voice : declaredVoice;
  const wants = (run) => (run.owner === root ? pageVoice : run.declaredVoice);
  const parts = [];
  const used = new Set();
  runs.forEach((run, i) => {
    if (used.has(i) || !run.sure || wants(run) === null || run.reading.voice === wants(run)) return;
    const target = run.reading.voice;
    // When the page is wrong, `sure` was judged against the wrong language. Judge again.
    if (run.owner === root && page.wrong && !sure(run.reading, run.text, pageVoice)) return;
    const members = [i];
    if (!run.attribute) {
      for (const step of [-1, 1]) {
        for (let j = i + step; runs[j]; j += step) {
          const next = runs[j];
          if (used.has(j) || next.attribute || next.name || next.owner !== run.owner) break;
          if (next.sure ? next.reading.voice !== target : !next.reading || next.reading.of(target) <= 0.2 || next.reading.of(target) <= next.reading.of(wants(run))) break;
          step < 0 ? members.unshift(j) : members.push(j);
        }
      }
    }
    members.forEach((j) => used.add(j));
    const text = members.map((j) => runs[j].text).join(" ¶ ");
    parts.push({
      declared: run.tag,
      declaredVoice: run.declaredVoice,
      voice: target,
      text,
      letters: members.reduce((sum, j) => sum + runs[j].letters, 0),
      attribute: run.attribute ?? null,
      element: run.element,
      elements: members.map((j) => runs[j].element),
    });
  });
  const maybe = runs
    .filter((run, i) => !used.has(i) && !run.name && !run.sure && likely(run.reading, run.text, wants(run)))
    .map((run) => ({ declared: run.tag, declaredVoice: run.declaredVoice, voice: run.reading.voice, text: run.text, letters: run.letters, attribute: run.attribute ?? null, element: run.element }));
  const names = runs
    .filter((run) => run.name && voiceOf(run.name) !== wants(run) && !run.attribute)
    .map((run) => ({ declared: run.tag, voice: voiceOf(run.name), text: run.text, element: run.element }));
  return { page, parts, maybe, names, tagged: tagged(runs, used, root) };
}

/** Every element inside the page with a lang of its own: is its text in that language? null means it's too short to tell. */
function tagged(runs, wrong, root) {
  const elements = new Map();
  runs.forEach((run, i) => {
    if (run.owner === root || run.declaredVoice === null) return;
    const seen = elements.get(run.owner) ?? { element: run.owner, declared: run.tag, right: null };
    if (wrong.has(i)) seen.right = false;
    else if (seen.right === null && run.sure && run.reading.voice === run.declaredVoice) seen.right = true;
    elements.set(run.owner, seen);
  });
  return [...elements.values()];
}
