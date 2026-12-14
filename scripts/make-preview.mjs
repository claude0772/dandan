// Turns the Expo web export (dist/) into a folder that can be hosted under any path:
// the bundle moves to app/index.js (some hosts reserve names starting with "_"), URLs become relative,
// and the page gets a descriptive title.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('preview', { recursive: true, force: true });
mkdirSync('preview/app', { recursive: true });
const dir = 'dist/_expo/static/js/web';
const bundle = readdirSync(dir).find((f) => f.endsWith('.js'));
cpSync(`${dir}/${bundle}`, 'preview/app/index.js');
let html = readFileSync('dist/index.html', 'utf8');
html = html
  .replace('<!doctype html>', '<!DOCTYPE html>')
  .replace(/src="\/_expo\/static\/js\/web\/[^"]+"/, 'src="app/index.js"')
  .replace('<link rel="icon" href="/favicon.ico"/>', '')
  .replace('<meta httpEquiv="X-UA-Compatible" content="IE=edge" />\n', '')
  .replace(
    '<title>DanDan</title>',
    '<title>DanDan – Traffic Ticket Helper (preview)</title>\n    <meta name="claude:search" content="Clickable preview of DanDan, a self-help tool for contesting a California traffic ticket in writing. A visitor checks a ticket for free, answers questions about what happened in English, Chinese or Spanish, and sees a draft statement and a mailing checklist. Mobile-style single column on a warm yellow background; payment is simulated." />',
  );
writeFileSync('preview/index.html', html);
console.log(html.match(/<script[^>]*>/)[0]);
