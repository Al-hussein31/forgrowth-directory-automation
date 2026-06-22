#!/usr/bin/env node
/**
 * Forge Growth Directory Automation Engine v2
 * 100% FREE — Playwright. No APIs needed.
 * Smart form filler scans by label/placeholder pattern.
 */

import { log } from 'crawlee';
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const NAP_PATH = resolve(__dirname, 'nap-business.json');
const REGISTRY_PATH = resolve(__dirname, 'directory-registry.json');
const LOG_PATH = resolve(__dirname, 'submission-log.json');

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const napRaw = JSON.parse(readFileSync(NAP_PATH, 'utf8'));
const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
const b = napRaw.business || {};
const c = napRaw.contact || {};
const a = napRaw.address || {};
const s = napRaw.social || {};
const uid = crypto.randomBytes(3).toString('hex');

function smartVal(placeholder, label, name, type) {
  const t = [placeholder, label, name].join(' ').toLowerCase();
  if (t.includes('password') && (t.includes('re') || t.includes('verify') || t.includes('confirm'))) return 'Meshgryd2025!Secure';
  if (t.includes('password')) return 'Meshgryd2025!Secure';
  if (t.includes('username') || t.includes('user name')) return `meshgryd${uid}`;
  if (t.includes('email') || type === 'email') return c.email || 'support@meshgrydsystems.com';
  if (t.includes('phone') || t.includes('tel') || t.includes('mobile') || type === 'tel') return c.phone || '+234 813 121 8410';
  if (t.includes('whatsapp')) return c.whatsapp || '+234 813 121 8410';
  if (t.includes('website') || t.includes('url') || t.includes('site')) return c.website || 'https://meshgrydsystems.com';
  if (t.includes('first name') || t.includes('firstname') || t.includes('fname')) return 'Meshgryd';
  if (t.includes('last name') || t.includes('lastname') || t.includes('lname') || t.includes('surname')) return 'Systems';
  if (t.includes('full name') || t.includes('your name') || t.includes('contact person') || t.includes('manager')) return 'Meshgryd Systems Team';
  if (t.includes('company') || t.includes('business name') || t.includes('organization') || t.includes('listing title')) return b.name || 'Meshgryd Systems';
  if (t.includes('address') || t.includes('street') || t.includes('location')) return a.formatted || '';
  if (t.includes('city') || t.includes('town')) return a.city || 'Abuja';
  if (t.includes('state') || t.includes('region') || t.includes('province')) return a.state || 'FCT';
  if (t.includes('postal') || t.includes('zip')) return a.postalCode || '900109';
  if (t.includes('country')) return a.country || 'Nigeria';
  if (t.includes('description') || t.includes('about') || t.includes('details') || t.includes('summary')) return b.description_medium || '';
  if (t.includes('tagline') || t.includes('slogan')) return b.tagline || 'Engineering Intelligent Growth';
  if (t.includes('category') || t.includes('industry') || t.includes('sector')) return napRaw.categories?.primary || 'Software Development Company';
  if (t.includes('keyword') || t.includes('tag')) return 'software development, AI automation, IoT, web dev, cloud';
  if (t.includes('hours') || t.includes('timing') || t.includes('open')) return 'Mon-Fri 09:00-17:00';
  if (t.includes('founded') || t.includes('established') || t.includes('year')) return String(b.yearFounded || '2025');
  if (t.includes('employee') || t.includes('staff') || t.includes('team')) return '2-10';
  if (t.includes('facebook')) return s.facebook || '';
  if (t.includes('linkedin')) return s.linkedin || '';
  if (t.includes('twitter') || t.includes('x.com')) return s.twitter || '';
  if (t.includes('instagram')) return s.instagram || '';
  if (t.includes('social') || t.includes('profile')) return `${s.linkedin || ''}, ${s.instagram || ''}`;
  if (t.includes('price') || t.includes('cost') || t.includes('rate')) return '$$$';
  return null;
}

async function fillForm(page) {
  await page.waitForTimeout(2000);
  const fields = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]):not([type="file"]), textarea, select')).map(el => {
      const lbl = (el.closest('label')?.innerText || el.previousElementSibling?.innerText || el.parentElement?.querySelector('label')?.innerText || '').trim();
      return { tag: el.tagName.toLowerCase(), name: el.name || '', id: el.id || '', type: el.type || '', placeholder: el.placeholder || '', label: lbl };
    });
  });

  let filled = 0;
  for (const f of fields) {
    const v = smartVal(f.placeholder, f.label, f.name, f.type);
    if (!v) continue;
    const sel = f.id ? `#${f.id}` : `${f.tag}[name="${f.name}"]`;
    try {
      const el = await page.$(sel);
      if (!el) continue;
      const tag = await el.evaluate(e => e.tagName.toLowerCase());
      const tp = await el.evaluate(e => e.type || '');
      if (tag === 'select') {
        try { await el.selectOption({ label: v }); } catch { try { const opts = await el.$$('option'); if (opts.length > 1) await opts[1].click(); } catch {} }
      } else if (tp === 'radio' || tp === 'checkbox') { await el.check(); }
      else { await el.fill(v); }
      filled++;
    } catch { continue; }
  }
  return filled;
}

async function clickSubmit(page) {
  const sels = ['input[type="submit"]','button[type="submit"]','input[type="image"]','button:has-text("Submit")','button:has-text("Register")','button:has-text("Sign Up")','button:has-text("Create")','button:has-text("Save")','button:has-text("Continue")','button:has-text("Next")'];
  for (const s of sels) {
    try { const b = await page.$(s); if (b && await b.isVisible()) { await b.click(); await page.waitForTimeout(3000); return true; } } catch {}
  }
  return false;
}

const slog = [];
function rec(name, status, url, msg) { slog.push({ directory:name, status, url, message:msg, timestamp:new Date().toISOString() }); log.info(`[${status.toUpperCase()}] ${name}: ${msg}`); }
function saveLog() {
  let e = []; if (existsSync(LOG_PATH)) { try { e = JSON.parse(readFileSync(LOG_PATH,'utf8')); } catch {} }
  writeFileSync(LOG_PATH, JSON.stringify([...e, ...slog], null, 2));
}

async function processOne(browser, d) {
  log.info(`\n▶ ${d.name}`);
  const ctx = await browser.newContext({ userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36', viewport:{width:1440,height:900} });
  const page = await ctx.newPage();
  try {
    await page.goto(d.submit_url, { timeout:20000, waitUntil:'domcontentloaded' });
    const f = await fillForm(page);
    log.info(`  Filled ${f} fields`);
    if (f > 0) {
      const ok = await clickSubmit(page);
      rec(d.name, ok ? 'submitted':'filled-only', d.submit_url, ok ? `Filled ${f} + submit` : `Filled ${f}, no submit button`);
    } else { rec(d.name, 'failed', d.submit_url, 'No fillable fields found'); }
  } catch(e) { rec(d.name, 'failed', d.submit_url, e.message.slice(0,200)); }
  finally { await ctx.close().catch(()=>{}); }
}

async function main() {
  log.info('='.repeat(50));
  log.info(' Forge Growth v2 — Playwright (FREE)');
  log.info(` ${b.name} · ${c.phone} · ${a.city}`);
  log.info('='.repeat(50));

  const dirs = (registry.viable_free_directories||[]).filter(d=>d.auto_submit);
  const list = ONLY ? dirs.filter(d=>d.name.toLowerCase().includes(ONLY.toLowerCase())) : dirs;
  if (!list.length) { log.error(`No match for "${ONLY}"`); process.exit(1); }

  if (DRY_RUN) { for (const d of list) rec(d.name,'dry-run',d.submit_url,d.auto_strategy||'smart fill'); saveLog(); log.info(`Dry run: ${list.length} dirs`); return; }

  log.info(`Submitting to ${list.length} directories\n`);
  let browser = await chromium.launch({ headless: true });

  for (const d of list) {
    try {
      await processOne(browser, d);
    } catch (e) {
      // Browser crashed — restart and retry this directory
      log.warn(`Browser crashed on ${d.name}, restarting...`);
      try { await browser.close().catch(() => {}); } catch {}
      browser = await chromium.launch({ headless: true });
      try {
        await processOne(browser, d);
      } catch (e2) {
        rec(d.name, 'failed', d.submit_url, `Crashed twice: ${e2.message.slice(0, 150)}`);
      }
    }
  }
  await browser.close().catch(()=>{});
  saveLog();
  const ct = slog.reduce((a,e)=>{a[e.status]=(a[e.status]||0)+1;return a;},{});
  log.info(`\nDone: submitted=${ct.submitted||0} failed=${ct.failed||0} filled-only=${ct['filled-only']||0}`);
}

main().catch(e=>{log.error(e.message);process.exit(1);});
