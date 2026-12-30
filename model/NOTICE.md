# Notices

Xiangliu's code and weights are released under the MIT licence (see `LICENSE`). The weights were trained on the text below. We know of no settled answer on whether trained weights are an adaptation of their training text, so this file gives the credit these licences ask for. The model files contain no sentences. `tests/parity_sentences.json` holds a small sample of the Common Voice text below (CC0), for testing.

## Training text

**Tatoeba**, https://tatoeba.org, by its contributors. Licensed CC BY 2.0 FR, https://creativecommons.org/licenses/by/2.0/fr/, with part of it also under CC0 1.0. Contributors are named in `TATOEBA-CONTRIBUTORS.txt`. Text was lower-cased and reduced to letters, and duplicates were removed.

**Common Voice sentences**, https://github.com/common-voice/common-voice, `server/data`, by Mozilla and its contributors. Released under CC0 1.0 as stated in that folder's `LICENSE` file and the repository's README. Files from Wikimedia projects, Europarl and SETimes, files from news sites, literature sites and publishers whose permission could not be confirmed, and test prompts were not used (`CV_EXCLUDED` in `training/sources.py`). Lines of 20 or more characters anywhere that match Wikipedia or Europarl text, and files that overlap Wikipedia heavily, were removed too (`training/blocklist.py`); shorter lines were not checked.

**SMOL and GATITOS**, https://huggingface.co/datasets/google/smol, by Google and the volunteers named in that dataset's README. Licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/. Only the side of each pair in the target language was used.

- Caswell et al., *SMOL: Professionally translated parallel data for 115 under-represented languages*, 2025. https://arxiv.org/abs/2502.12301
- Jones et al., *GATITOS: Using a New Multilingual Lexicon for Low-resource Machine Translation*, EMNLP 2023. https://aclanthology.org/2023.emnlp-main.26/

TICO-19 (https://tico-19.github.io/) was not used: its rows translate Wikimedia pages, PubMed Central articles under their own licences, and CMU sentences.

Sources were filtered by what each one states, by file names and by text matching; some Wikipedia sentences may remain.

## Language codes and names

Language codes and reference names are from ISO 639-3, with iso639-3.sil.org as the source. Qualifiers in parentheses were removed from the names for display. The label `und` is the standard's code for undetermined.

## Read to choose settings and to score, not trained on, not redistributed

**FLORES-200**, https://github.com/facebookresearch/flores, CC BY-SA 4.0. Its dev split helped choose which labels stayed and set the two numbers of the probability scale, `temperature_base` and `temperature_short` in `config.json`. Its devtest split was used for scoring.

**WiLI-2018**, https://doi.org/10.5281/zenodo.841984, ODbL 1.0. Its train split helped choose which labels stayed. Its test split was used for scoring. Both splits' sentences were used to find and remove Wikipedia text from the training sources.

**Europarl**, https://www.statmt.org/europarl/, v7 and v10. Used only to find and remove parliament text from the training sources.

## Competitors compared in the card

Scored as distributed; not included here. `lid.176` is CC BY-SA 3.0 per fasttext.cc. `facebook/fasttext-language-identification` is CC BY-NC 4.0. GlotLID is Apache 2.0 plus notices. OpenLID-v3 is GPL-3.0.
