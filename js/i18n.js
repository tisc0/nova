// Languages of the user interface.
//
// The English text in the code and in index.html is the key: a text without a translation is shown in English.
// To add a language: copy js/lang/fr.js, translate it, add it to LANGUAGES below and to APP_SHELL in
// service-worker.js. The Settings screen lists it by itself. Texts without a translation are reported in the console.
//
// - tr('Saved to {name}', { name })          one text, {name} is filled in
// - trn(n, '1 drill', '{n} drills')          depends on a number (the plural text is the key)
// - index.html is translated by itself. A sentence with tags inside needs data-i18n on its element, so that it
//   is translated as a whole; translate="no" keeps a text as it is.
import { KEYS } from './constants.js';
import fr from './lang/fr.js';

export const LANGUAGES = {
    en: { name: 'English', texts: null },
    fr: { name: 'Français', texts: fr }
};

export let language = 'en';
let plural = null;

const own = (code) => Object.hasOwn(LANGUAGES, code);
const browserLanguages = () => navigator.languages || [navigator.language || 'en'];

// The saved choice, otherwise the first language of the browser that we have, otherwise English
function detectLanguage() {
    let saved = null;
    try { saved = localStorage.getItem(KEYS.language); } catch (e) { /* not saved */ }
    if (saved && own(saved)) return saved;
    return browserLanguages().map(l => l.split('-')[0].toLowerCase()).find(own) || 'en';
}

function useLanguage(code) {
    language = code;
    plural = new Intl.PluralRules(code);
    document.documentElement.lang = code;
    translatePage();
}

export function initLanguage() { useLanguage(detectLanguage()); }

export function setLanguage(code) {
    if (!own(code) || code === language) return;
    try { localStorage.setItem(KEYS.language, code); } catch (e) { /* not saved */ }
    useLanguage(code);
    document.dispatchEvent(new CustomEvent('language-changed'));
}

// For dates and numbers: the region set in the browser (fr-CH, ...). English keeps the browser's own format.
export function locale() {
    if (language === 'en') return undefined;
    return browserLanguages().find(l => l.split('-')[0].toLowerCase() === language) || language;
}

const reported = new Set();
function lookup(text) {
    const texts = LANGUAGES[language].texts;
    if (!texts) return text;
    if (Object.hasOwn(texts, text)) return texts[text];
    if (!reported.has(text)) { reported.add(text); console.warn(`No translation (${language}): ${text}`); }
    return null;
}

const fill = (text, params) => params
    ? text.replace(/\{(\w+)\}/g, (all, name) => Object.hasOwn(params, name) ? params[name] : all)
    : text;

export function tr(text, params) { return fill(lookup(text) ?? text, params); }

export function trn(n, one, other, params) {
    const found = LANGUAGES[language].texts ? lookup(other) : null;
    const text = found ? (found[plural.select(n)] ?? found.other) : (n === 1 ? one : other);
    return fill(text, { n, ...params });
}

// --- Texts of index.html ---
// The English originals are collected once at the start, before the code writes anything into the page (names of
// own drills must not be translated). So the language can be changed at any time.
let pageTexts = null;   // [{ text, show(translation) }]

function collectPageTexts() {
    const list = [];
    const add = (raw, show) => {
        const text = raw.replace(/\s+/g, ' ').trim();
        if (/\p{L}/u.test(text)) list.push({ text, show });
    };
    document.querySelectorAll('[data-i18n]').forEach(el => add(el.innerHTML, t => { el.innerHTML = t; }));

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement.closest('[data-i18n], [translate="no"], script')) continue;
        const raw = node.nodeValue, current = node;
        // Spaces around the text stay as they are
        add(raw, t => { current.nodeValue = raw.match(/^\s*/)[0] + t + raw.match(/\s*$/)[0]; });
    }
    ['title', 'placeholder', 'aria-label'].forEach(attr => {
        document.querySelectorAll(`[${attr}]:not([translate="no"])`).forEach(el =>
            add(el.getAttribute(attr), t => el.setAttribute(attr, t)));
    });
    return list;
}

function translatePage() {
    if (!pageTexts) pageTexts = collectPageTexts();
    pageTexts.forEach(({ text, show }) => show(tr(text)));
}
