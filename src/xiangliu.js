// Xiangliu in JavaScript, with no dependencies. Runs in browsers and Node.
//
//   import { Xiangliu } from "./xiangliu.js";
//   const model = await Xiangliu.fromUrl("./");   // in a browser; in Node, pass the file bytes to `new Xiangliu`
//   model.identify("Bonjour tout le monde");   // { code: "fra", name: "French", probability: 0.99... }
//
// tests/test_parity.py holds this file and xiangliu_lid.py to the same answers.

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;
const SECOND_PRIME = 2654435761;
const SPACE = 32;
const MAX_CHARACTERS = 100000; // of the input; nothing past this is read
const MAX_LETTERS = 20000; // of the cleaned text; far more than the answer needs

/** The first MAX_CHARACTERS code points of `text`, as Python's text[:MAX_CHARACTERS] would give. */
function head(text) {
  let count = 0;
  let end = 0;
  for (const ch of text) {
    if (count === MAX_CHARACTERS) return text.slice(0, end);
    count += 1;
    end += ch.length;
  }
  return text;
}

/** NFC, lower case, runs of anything but letters and marks become one space. */
export function clean(text) {
  return text.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}]+/gu, " ").trim();
}

function limitedCodePoints(cleaned) {
  const letters = [];
  for (const ch of cleaned) {
    if (letters.length === MAX_LETTERS) break;
    letters.push(ch.codePointAt(0));
  }
  while (letters.length > 0 && letters[letters.length - 1] === SPACE) letters.pop();
  return letters;
}

/** The two table rows of every character n-gram of length 1 to `orders`. `buckets` is a power of two. */
export function ngramIds(cleaned, orders, buckets) {
  const letters = limitedCodePoints(cleaned);
  if (letters.length === 0) return [];
  const chars = [SPACE, ...letters, SPACE];
  const hashes = new Uint32Array(chars.length).fill(FNV_OFFSET);
  const mask = buckets - 1;
  const ids = [];
  for (let order = 1; order <= orders; order++) {
    const count = chars.length - order + 1;
    for (let i = 0; i < count; i++) {
      const hash = Math.imul((hashes[i] ^ chars[i + order - 1]) >>> 0, FNV_PRIME) >>> 0;
      hashes[i] = hash;
      if (order === 1 && chars[i] === SPACE) continue; // A lone space says nothing about the language.
      ids.push(((hash ^ (hash >>> 15)) >>> 0) & mask);
      ids.push(((Math.imul(hash, SECOND_PRIME) >>> 0) >>> 9) & mask);
    }
  }
  return ids;
}

function readSafetensors(buffer) {
  const view = new DataView(buffer);
  const headerSize = Number(view.getBigUint64(0, true));
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, headerSize)));
  const body = 8 + headerSize;
  const types = { I8: Int8Array, F32: Float32Array };
  const tensors = {};
  for (const [name, info] of Object.entries(header)) {
    if (name === "__metadata__") continue;
    const [start, end] = info.data_offsets;
    // slice() copies, which also gives Float32Array the alignment it needs.
    tensors[name] = { data: new types[info.dtype](buffer.slice(body + start, body + end)), shape: info.shape };
  }
  return tensors;
}

export class Xiangliu {
  /** `weights` is an ArrayBuffer, or a typed array such as a Node Buffer. */
  constructor(config, weights) {
    const buffer = ArrayBuffer.isView(weights) ? weights.buffer.slice(weights.byteOffset, weights.byteOffset + weights.byteLength) : weights;
    const tensors = readSafetensors(buffer);
    this.config = config;
    this.sizeBytes = buffer.byteLength;
    this.orders = config.ngram_orders;
    this.buckets = config.buckets;
    this.dim = config.dim;
    this.languages = config.languages;
    this.scale = config.embedding_scale;
    this.embedding = tensors.embedding.data;
    this.hiddenWeight = tensors["hidden.weight"].data;
    this.hiddenBias = tensors["hidden.bias"].data;
    this.outputWeight = tensors["output.weight"].data;
    this.outputBias = tensors["output.bias"].data;
    this.hiddenSize = tensors["hidden.bias"].shape[0];
    this.labelCount = tensors["output.bias"].shape[0];
  }

  static async fromUrl(base) {
    const root = base.endsWith("/") ? base : `${base}/`;
    const [config, weights] = await Promise.all([
      fetch(`${root}config.json`).then((r) => {
        if (!r.ok) throw new Error(`config.json: HTTP ${r.status}`);
        return r.json();
      }),
      fetch(`${root}model.safetensors`).then((r) => {
        if (!r.ok) throw new Error(`model.safetensors: HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
    ]);
    return new Xiangliu(config, weights);
  }

  /** Probabilities in `config.languages` order, or null if the text has no letters. */
  allowed(only) {
    if (only === null) return null;
    const allowed = new Set(typeof only === "string" ? [only] : only);
    if (allowed.size === 0) throw new Error("only must name at least one language");
    for (const code of allowed) {
      if (!this.languages.some((language) => language.code === code)) throw new Error(`unknown language code: ${code}`);
    }
    return allowed;
  }

  probabilities(text, only = null) {
    const allowed = this.allowed(only);
    const cleaned = clean(head(text));
    const ids = ngramIds(cleaned, this.orders, this.buckets);
    if (ids.length === 0) return null;

    const { dim, hiddenSize, labelCount } = this;
    const pooled = new Float64Array(dim);
    for (const id of ids) {
      const row = id * dim;
      for (let j = 0; j < dim; j++) pooled[j] += this.embedding[row + j];
    }
    for (let j = 0; j < dim; j++) pooled[j] = (pooled[j] / ids.length) * this.scale;

    const hidden = new Float64Array(hiddenSize);
    for (let i = 0; i < hiddenSize; i++) {
      let sum = this.hiddenBias[i];
      for (let j = 0; j < dim; j++) sum += this.hiddenWeight[i * dim + j] * pooled[j];
      hidden[i] = sum > 0 ? sum : 0;
    }

    // Length in code points, to match Python's len().
    const length = Math.max(limitedCodePoints(cleaned).length, 1);
    const temperature = this.config.temperature_base + this.config.temperature_short / Math.sqrt(length);
    const logits = new Float64Array(labelCount);
    let best = -Infinity;
    for (let i = 0; i < labelCount; i++) {
      let sum = this.outputBias[i];
      for (let j = 0; j < hiddenSize; j++) sum += this.outputWeight[i * hiddenSize + j] * hidden[j];
      logits[i] = sum / temperature;
    }
    if (allowed !== null) {
      for (let i = 0; i < labelCount; i++) if (!allowed.has(this.languages[i].code)) logits[i] = -Infinity;
    }
    for (const value of logits) if (value > best) best = value;
    let total = 0;
    const weights = logits.map((value) => {
      const weight = Math.exp(value - best);
      total += weight;
      return weight;
    });
    return weights.map((weight) => weight / total);
  }

  /** The `k` most likely languages, best first. */
  top(text, k = 3, only = null) {
    if (k < 0) throw new Error("k must not be negative");
    const probabilities = this.probabilities(text, only);
    if (!probabilities) return [{ code: "und", name: "Undetermined", probability: 0 }].slice(0, k);
    return Array.from(probabilities.keys())
      .sort((a, b) => probabilities[b] - probabilities[a] || a - b)
      .slice(0, k)
      .map((i) => ({ ...this.languages[i], probability: probabilities[i] }));
  }

  identify(text, only = null) {
    return this.top(text, 1, only)[0];
  }
}
