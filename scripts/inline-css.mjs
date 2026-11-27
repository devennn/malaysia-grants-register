/**
 * Post-build: inline the stylesheet into dist/index.html to break the
 * HTML -> CSS -> font request chain (fonts then start at HTML parse).
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const dist = new URL('../dist/', import.meta.url).pathname;
let html = readFileSync(`${dist}index.html`, 'utf8');

const cssFile = readdirSync(`${dist}assets`).find((f) => /^style-.*\.css$/.test(f));
if (!cssFile) throw new Error('built stylesheet not found');
const css = readFileSync(`${dist}assets/${cssFile}`, 'utf8');

html = html.replace(/<link rel="stylesheet"[^>]*>/, `<style>${css}</style>`);
writeFileSync(`${dist}index.html`, html);
console.log(`inline-css: inlined ${cssFile} (${css.length} bytes)`);
