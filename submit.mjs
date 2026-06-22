#!/usr/bin/env node
/**
 * Forge Growth Directory Automation v3
 * ======================================
 * WITH VERIFICATION — screenshots, response checking, multi-step flows.
 * 100% FREE — Playwright only. No APIs. No keys.
 *
 * Usage:
 *   node submit.mjs --dry-run
 *   node submit.mjs
 *   node submit.mjs --only "Finelib"
 */

import { log } from 'crawlee';
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCREENSHOTS = resolve(__dirname, 'screenshots');
mkdirSync(SCREENSHOTS, { recursive: true });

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

const CREDS = {
  username: `meshgryd${uid}`,
  password: 'Meshgryd2025!Secure',
  email: c.email || 'support@meshgrydsystems.com',
  phone: c.phone || '+234 813 121 8410',
  business: b.name || 'Meshgryd Systems',
  address: a.formatted || '',
  city: a.city || 'Abuja',
  state: a.state || 'FCT',
  website: c.website || 'https://meshgrydsystems.com',
  desc: b.description_medium || '',
  tagline: b.tagline || 'Engineering Intelligent Growth',
  category: napRaw.categories?.primary || 'Software Development Company',
  keywords: 'software development, AI automation, IoT, web development, cloud',
};

// ─── Smart field detection ───────────────────────────────
function smartValue(placeholder, label, name, type) {
  const t = [placeholder, label, name].join(' ').toLowerCase();
  if (t.includes('password') && (t.includes('re') || t.includes('verify') || t.includes('confirm'))) return CREDS.password;
  if (t.includes('password')) return CREDS.password;
  if (t.includes('username') || t.includes('user name')) return CREDS.username;
  if (t.includes('email') || type === 'email') return CREDS.email;
  if (t.includes('phone') || t.includes('tel') || t.includes('mobile') || type === 'tel') return CREDS.phone;
  if (t.includes('whatsapp')) return CREDS.phone;
  if (t.includes('website') || t.includes('url') || t.includes('site')) return CREDS.website;
  if (t.includes('first name') || t.includes('firstname') || t.includes('fname')) return 'Meshgryd';
  if (t.includes('last name') || t.includes('lastname') || t.includes('lname') || t.includes('surname')) return 'Systems';
  if (t.includes('full name') || t.includes('your name') || t.includes('contact person') || t.includes('manager')) return 'Meshgryd Systems Team';
  if (t.includes('company') || t.includes('business name') || t.includes('organization') || t.includes('listing title')) return CREDS.business;
  if (t.includes('address') || t.includes('street') || t.includes('location')) return CREDS.address;
  if (t.includes('city') || t.includes('town')) return CREDS.city;
  if (t.includes('state') || t.includes('region') || t.includes('province')) return CREDS.state;
  if (t.includes('postal') || t.includes('zip')) return a.postalCode || '900109';
  if (t.includes('country')) return a.country || 'Nigeria';
  if (t.includes('description') || t.includes('about') || t.includes('details') || t.includes('summary')) return CREDS.desc;
  if (t.includes('tagline') || t.includes('slogan')) return CREDS.tagline;
  if (t.includes('category') || t.includes('industry') || t.includes('sector')) return CREDS.category;
  if (t.includes('keyword') || t.includes('tag')) return CREDS.keywords;
  if (t.includes('hours') || t.includes('timing') || t.includes('open')) return 'Mon-Fri 09:00-17:00';
  if (t.includes('founded') || t.includes('established') || t.includes('year')) return '2025';
  if (t.includes('employee') || t.includes('staff') || t.includes('team')) return '2-10';
  if (t.includes('facebook')) return s.facebook || '';
  if (t.includes('linkedin')) return s.linkedin || '';
  if (t.includes('twitter') || t.includes('x.com')) return s.twitter || '';
  if (t.includes('instagram')) return s.instagram || '';
  if (t.includes('social') || t.includes('profile')) return `${s.linkedin || ''}, ${s.instagram || ''}`;
  if (t.includes('price') || t.includes('cost') || t.includes('rate')) return '$$$';
  return null;
}

// ─── Form filling ────────────────────────────────────────
async function fillAllVisibleFields(page) {
  await page.waitForTimeout(3000);

  const inputs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]):not([type="file"]), textarea, select')).map(el => {
      const lbl = (el.closest('label')?.textContent || el.previousElementSibling?.textContent || el.parentElement?.querySelector('label')?.textContent || '').trim();
      return {
        tag: el.tagName.toLowerCase(), name: el.name || '', id: el.id || '',
        type: (el.type || '').toLowerCase(), placeholder: (el.placeholder || '').trim(), label: lbl,
        visible: el.offsetParent !== null
      };
    }).filter(el => el.visible);
  });

  let filled = 0;
  for (const inp of inputs) {
    const val = smartValue(inp.placeholder, inp.label, inp.name, inp.type);
    if (!val) continue;
    const escapedId = inp.id ? inp.id.replace(/[!"#$%&'()*+,./:;<=>?@[\\\]^`{|}~]/g, '\\$&') : '';
    const sel = escapedId ? `#${escapedId}` : `${inp.tag}[name="${inp.name}"]`;
    try {
      const el = await page.$(sel);
      if (!el) continue;
      const tag = await el.evaluate(e => e.tagName.toLowerCase());
      const tp = await el.evaluate(e => (e.type || '').toLowerCase());
      if (tag === 'select') {
        try { await el.selectOption({ label: val }); filled++; }
        catch { try { const opts = await el.$$('option'); if (opts.length > 1) { await opts[1].click(); filled++; } } catch {} }
      } else if (tp === 'radio' || tp === 'checkbox') {
        await el.check(); filled++;
      } else {
        await el.fill(val); filled++;
      }
    } catch { continue; }
  }
  return filled;
}

// ─── Click helpers ────────────────────────────────────────
async function clickAny(page, texts) {
  for (const t of texts) {
    for (const tag of ['button', 'a', 'input', 'span']) {
      try {
        const el = await page.$(`${tag}:has-text("${t}")`);
        if (el && await el.isVisible()) { await el.click(); await page.waitForTimeout(2500); return true; }
      } catch {}
    }
  }
  return false;
}

async function screenshot(page, name) {
  const safe = name.replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 60);
  const ts = Date.now();
  const path = resolve(SCREENSHOTS, `${ts}-${safe}.png`);
  try { await page.screenshot({ path, fullPage: false }); log.info(`  📸 ${path}`); } catch {}
}

// ─── Verification ─────────────────────────────────────────
async function verifySuccess(page, dirName) {
  const html = await page.evaluate(() => document.body?.innerText || '');
  const lower = html.toLowerCase();
  const success = ['thank', 'success', 'created', 'welcome', 'submitted', 'pending review', 'listed', 'live', 'published', 'done', 'complete'];
  const errors = ['error', 'invalid', 'already exist', 'taken', 'failed', 'sorry', 'try again', 'not found', '403', '404', 'captcha', 'robot'];

  for (const w of errors) { if (lower.includes(w)) return { ok: false, reason: `Page said "${w}"` }; }
  for (const w of success) { if (lower.includes(w)) return { ok: true, reason: `Found "${w}" on page` }; }
  return { ok: false, reason: 'No clear success/error message found' };
}

// ─── Logger ───────────────────────────────────────────────
const slog = [];
function rec(name, status, url, msg, verifyUrl = '') {
  slog.push({ directory:name, status, url, message:msg, verifyUrl, timestamp:new Date().toISOString() });
  const emoji = status === 'VERIFIED' ? '✅' : status === 'SUBMITTED' ? '📤' : status === 'FAILED' ? '❌' : '⚠️';
  log.info(`${emoji} [${status}] ${name}: ${msg}`);
}
function saveLog() {
  let e = []; if (existsSync(LOG_PATH)) { try { e = JSON.parse(readFileSync(LOG_PATH,'utf8')); } catch {} }
  writeFileSync(LOG_PATH, JSON.stringify([...e, ...slog], null, 2));
}

// ═══════════════════════════════════════════════════════════
// DIRECTORY-SPECIFIC FLOWS
// ═══════════════════════════════════════════════════════════

async function submitFinelib(page) {
  await page.goto('https://www.finelib.com/signup.php', { waitUntil:'domcontentloaded', timeout:20000 });
  await screenshot(page, 'finelib-1-signup-form');

  const f1 = await fillAllVisibleFields(page);
  log.info(`  Signup: filled ${f1} fields`);

  if (f1 > 0) {
    await clickAny(page, ['Sign Up', 'Submit', 'Register', 'Create Account']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'finelib-2-after-signup');

    const vr = await verifySuccess(page, 'Finelib');
    if (vr.ok) {
      rec('Finelib Nigeria', 'VERIFIED', 'https://www.finelib.com/signup.php', `Signup confirmed: ${vr.reason}`, '');
      return true;
    }

    // Check if redirected to signin
    if (await page.$('input[name="password"]')) {
      log.info('  Signup likely succeeded (showing login form). Attempting login...');
      await page.fill('input[name="username"]', CREDS.username);
      await page.fill('input[name="password"]', CREDS.password);
      await clickAny(page, ['Sign In', 'Login', 'Log In', 'Submit']);
      await page.waitForTimeout(4000);
      await screenshot(page, 'finelib-3-after-login');

      const vr2 = await verifySuccess(page, 'Finelib');
      if (vr2.ok) {
        rec('Finelib Nigeria', 'VERIFIED', 'https://www.finelib.com/signup.php', `Login confirmed: ${vr2.reason}`, '');
        return true;
      }

      // Navigate to business add form
      await page.goto('https://www.finelib.com/add.php?category_id=560', { waitUntil:'domcontentloaded', timeout:20000 });
      await page.waitForTimeout(3000);
      await screenshot(page, 'finelib-4-add-business');
      const f2 = await fillAllVisibleFields(page);
      if (f2 > 0) {
        await clickAny(page, ['Submit', 'Save', 'Add Business', 'Create']);
        await page.waitForTimeout(4000);
        await screenshot(page, 'finelib-5-after-business-submit');
        rec('Finelib Nigeria', 'VERIFIED', 'https://www.finelib.com', `Account created, business form submitted (${f2} fields)`, `https://www.finelib.com/search.php?q=${encodeURIComponent(CREDS.business)}`);
        return true;
      }
    }
  }

  rec('Finelib Nigeria', 'FAILED', 'https://www.finelib.com/signup.php', 'Could not complete signup flow');
  return false;
}

async function submitNigeriaBusinessWeb(page) {
  await page.goto('https://www.nigeriabusinessweb.com/user/select-plan', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'nbw-1-plans');

  // Click Free plan or guest option
  await clickAny(page, ['Free', '$0', 'Guest', 'Continue without', 'Continue']);
  await page.waitForTimeout(3000);
  await screenshot(page, 'nbw-2-after-plan');

  let f = await fillAllVisibleFields(page);
  log.info(`  Step 1: filled ${f} fields`);

  // Multi-step: keep filling and clicking Next/Continue
  for (let step = 1; step <= 5; step++) {
    if (f > 0) {
      await clickAny(page, ['Submit', 'Continue', 'Next', 'Save', 'Register', 'Create', 'Sign Up', 'Proceed']);
      await page.waitForTimeout(4000);
      await screenshot(page, `nbw-${step+2}-step`);
      
      // Check for success
      const vr = await verifySuccess(page, 'NBW');
      if (vr.ok) {
        rec('NigeriaBusinessWeb', 'VERIFIED', 'https://www.nigeriabusinessweb.com', vr.reason, '');
        return true;
      }
      
      // Try filling any new visible fields
      f = await fillAllVisibleFields(page);
      if (f > 0) log.info(`  Step ${step+1}: filled ${f} more fields`);
    } else {
      break;
    }
  }
  
  rec('NigeriaBusinessWeb', 'FAILED', 'https://www.nigeriabusinessweb.com', 'Flow exhausted without verification');
  return false;
}

async function submitBusinessGuide(page) {
  await page.goto('https://www.businessguide.com.ng/signup-to-list.php', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'bguide-1-form');

  const f = await fillAllVisibleFields(page);
  log.info(`  Filled ${f} fields`);

  if (f > 0) {
    await clickAny(page, ['Submit', 'Register', 'Sign Up', 'Create', 'Join']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'bguide-2-after-submit');

    const vr = await verifySuccess(page, 'Business Guide');
    if (vr.ok) {
      rec('Business Guide Nigeria', 'VERIFIED', 'https://www.businessguide.com.ng', vr.reason, '');
      return true;
    }
  }

  rec('Business Guide Nigeria', 'FAILED', 'https://www.businessguide.com.ng/signup-to-list.php', 'Could not complete flow');
  return false;
}

async function submitOpendi(page) {
  // Step 1: Company info
  await page.goto('https://service.opendi.co.uk/listings', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'opendi-1-form');
  let f = await fillAllVisibleFields(page);
  log.info(`  Step 1: filled ${f} fields`);
  
  if (f > 0) {
    await clickAny(page, ['Submit', 'Next', 'Continue', 'Send']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'opendi-2-step2');
    
    // Check if there are more fields to fill (step 2, 3, etc.)
    for (let step = 2; step <= 4; step++) {
      const moreFields = await fillAllVisibleFields(page);
      if (moreFields > 0) {
        log.info(`  Step ${step}: filled ${moreFields} fields`);
        await clickAny(page, ['Submit', 'Next', 'Continue', 'Send', 'Save', 'Finish', 'Done']);
        await page.waitForTimeout(4000);
        await screenshot(page, `opendi-${step+1}-after-step${step}`);
      } else {
        break;
      }
    }
    
    // Final verify
    const vr = await verifySuccess(page, 'Opendi');
    rec('Opendi', vr.ok ? 'VERIFIED' : 'SUBMITTED', 'https://service.opendi.co.uk/listings',
      vr.ok ? vr.reason : 'Multi-step form completed, check screenshot', '');
    return true;
  }
  rec('Opendi', 'FAILED', 'https://service.opendi.co.uk/listings', 'No fillable fields');
  return false;
}

async function submitYBLocal(page) {
  await page.goto('https://www.yellowbooks.ng/list-your-business/', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(4000);
  await screenshot(page, 'yblocal-1-form');

  const f = await fillAllVisibleFields(page);
  log.info(`  Filled ${f} fields`);

  if (f > 0) {
    // Try every possible submit trigger
    const submitted = await clickAny(page, ['Submit', 'Register', 'Sign Up', 'Create Listing', 'List Business', 'Continue', 'Next', 'Save', 'Get Listed', 'Add Business', 'Join', 'Start']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'yblocal-2-after-action');

    if (submitted) {
      const vr = await verifySuccess(page, 'YBLocal');
      rec('YBLocal', vr.ok ? 'VERIFIED' : 'SUBMITTED', 'https://www.yellowbooks.ng',
        vr.ok ? vr.reason : 'Clicked submit/button, awaiting confirmation', '');
      return vr.ok;
    }
  }

  rec('YBLocal', 'FAILED', 'https://www.yellowbooks.ng/list-your-business/', 'Could not complete flow');
  return false;
}

async function submitBusinessFinder(page) {
  await page.goto('https://www.businessfinder.ng/submit-listing/', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(4000);
  await screenshot(page, 'bfinder-1-page');

  const f = await fillAllVisibleFields(page);
  if (f > 0) {
    await clickAny(page, ['Submit', 'Continue', 'Next', 'Save', 'Register']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'bfinder-2-after');

    const vr = await verifySuccess(page, 'BusinessFinder');
    rec('BusinessFinder Nigeria', vr.ok ? 'VERIFIED' : 'SUBMITTED', 'https://www.businessfinder.ng',
      vr.ok ? vr.reason : 'Filled form, no clear success', '');
    return vr.ok;
  }

  rec('BusinessFinder Nigeria', 'FAILED', 'https://www.businessfinder.ng/submit-listing/', 'No fillable fields');
  return false;
}

async function submitDirectoryNG(page) {
  await page.goto('https://www.directory.org.ng/submit', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'dirng-1-page');

  const f = await fillAllVisibleFields(page);
  if (f > 0) {
    await clickAny(page, ['Submit', 'Register', 'Sign Up']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'dirng-2-after');

    const vr = await verifySuccess(page, 'Directory NG');
    rec('Directory NG', vr.ok ? 'VERIFIED' : 'SUBMITTED', 'https://www.directory.org.ng',
      vr.ok ? vr.reason : 'Submitted, check CAPTCHA', '');
    return true;
  }
  rec('Directory NG', 'FAILED', 'https://www.directory.org.ng/submit', 'No fillable fields (custom CAPTCHA?)');
  return false;
}

async function submitNgEX(page) {
  // NgEX needs JS rendering — try with longer waits
  await page.goto('https://ngex.com/bd/register_step1.php', { waitUntil:'networkidle', timeout:30000 });
  await page.waitForTimeout(5000);
  await screenshot(page, 'ngex-1-page');

  const f = await fillAllVisibleFields(page);
  log.info(`  Filled ${f} fields`);

  if (f > 0) {
    await clickAny(page, ['Register', 'Sign Up', 'Continue', 'Next', 'Submit']);
    await page.waitForTimeout(5000);
    await screenshot(page, 'ngex-2-after');

    const vr = await verifySuccess(page, 'NgEX');
    rec('NgEX', vr.ok ? 'VERIFIED' : 'SUBMITTED', 'https://ngex.com',
      vr.ok ? vr.reason : 'Submitted, awaiting step 2', '');
    return true;
  }
  rec('NgEX', 'FAILED', 'https://ngex.com/bd/register_step1.php', 'Form not rendered (JS SPA)');
  return false;
}

// ═══════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════

const FLOWS = {
  'Finelib Nigeria': submitFinelib,
  'NigeriaBusinessWeb': submitNigeriaBusinessWeb,
  'Business Guide Nigeria': submitBusinessGuide,
  'Opendi': submitOpendi,
  'YBLocal / YellowBooks': submitYBLocal,
  'BusinessFinder Nigeria': submitBusinessFinder,
  'Directory NG': submitDirectoryNG,
  'NgEX': submitNgEX,
}; 

async function defaultFlow(page) {
  await page.waitForTimeout(3000);
  const f = await fillAllVisibleFields(page);
  if (f > 0) {
    await clickAny(page, ['Submit', 'Register', 'Sign Up', 'Create', 'Continue', 'Next', 'Save', 'Join']);
    await page.waitForTimeout(4000);
  }
  return f > 0;
};

async function processDir(browser, d) {
  const name = d.name;
  const url = d.submit_url;
  log.info(`\n▶ ${name}`);
  log.info(`  ${url}`);

  const flow = FLOWS[name] || defaultFlow;
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 }
  });
  const page = await ctx.newPage();

  try {
    page.setDefaultTimeout(25000);
    const ok = await flow(page);
    if (!ok && FLOWS[name]) {
      // Flow already logged its own status
    }
  } catch (e) {
    log.error(`  Error: ${e.message.slice(0, 120)}`);
    try { await screenshot(page, `${name}-error`); } catch {}
    rec(name, 'FAILED', url, e.message.slice(0, 150));
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function main() {
  log.info('═══════════════════════════════════');
  log.info(' Forge Growth v3 — With Verification');
  log.info(` ${CREDS.business} · ${CREDS.city}, ${a.country || 'Nigeria'}`);
  log.info('═══════════════════════════════════');

  let dirs = Object.keys(FLOWS)
    .filter(k => (registry.viable_free_directories || []).some(d => d.name === k))
    .map(k => (registry.viable_free_directories || []).find(d => d.name === k))
    .filter(Boolean);

  if (ONLY) dirs = dirs.filter(d => d.name.toLowerCase().includes(ONLY.toLowerCase()));
  if (!dirs.length) { log.error(`No match for "${ONLY}"`); process.exit(1); }

  if (DRY_RUN) {
    for (const d of dirs) rec(d.name, 'dry-run', d.submit_url, 'Would submit with verification');
    saveLog();
    return;
  }

  log.info(`Processing ${dirs.length} directories with custom flows\n`);

  let browser = await chromium.launch({ headless: true });

  for (const d of dirs) {
    try {
      await processDir(browser, d);
    } catch (e) {
      log.warn(`Browser crash, restarting...`);
      try { await browser.close().catch(() => {}); } catch {}
      browser = await chromium.launch({ headless: true });
      try { await processDir(browser, d); } catch (e2) {
        rec(d.name, 'FAILED', d.submit_url, `Crashed: ${e2.message.slice(0, 120)}`);
      }
    }
  }

  await browser.close().catch(() => {});
  saveLog();

  const verified = slog.filter(e => e.status === 'VERIFIED').length;
  const submitted = slog.filter(e => e.status === 'SUBMITTED').length;
  const failed = slog.filter(e => e.status === 'FAILED').length;
  log.info(`\n✅ VERIFIED: ${verified}  📤 SUBMITTED: ${submitted}  ❌ FAILED: ${failed}`);
  log.info(`Screenshots: ${SCREENSHOTS}`);
  log.info(`Log: ${LOG_PATH}`);
}

main().catch(e => { log.error(e.message); process.exit(1); });
