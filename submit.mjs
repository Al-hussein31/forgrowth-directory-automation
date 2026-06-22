#!/usr/bin/env node
/**
 * Forge Growth Directory Automation v4
 * ======================================
 * WITH EMAIL VERIFICATION — Guerrilla Mail auto-handles confirmation links.
 * 100% FREE stack — Playwright + Guerrilla Mail API. No keys. No cost.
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
const HEADFUL = args.includes('--show');

const napRaw = JSON.parse(readFileSync(NAP_PATH, 'utf8'));
const registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8'));
const b = napRaw.business || {};
const c = napRaw.contact || {};
const a = napRaw.address || {};
const s = napRaw.social || {};

// ═══════════════════════════════════════════════════════════
// GUERRILLA MAIL — temp inbox for verification emails
// ═══════════════════════════════════════════════════════════

let GM = { email: '', sid: '', alias: '', timestamp: 0, inbox: [] };

async function gmInit() {
  const r = await fetch('https://api.guerrillamail.com/ajax.php?f=get_email_address&lang=en');
  const j = await r.json();
  GM = { email: j.email_addr, sid: j.sid_token, alias: j.alias, timestamp: Date.now(), inbox: [] };
  log.info(`📧 Temp inbox: ${GM.email}`);
  return GM;
}

async function gmFetch() {
  try {
    const r = await fetch(`https://api.guerrillamail.com/ajax.php?f=fetch_email&sid_token=${GM.sid}`);
    const txt = await r.text();
    if (!txt || txt.trim() === '') { GM.inbox = []; return []; }
    const j = JSON.parse(txt);
    GM.inbox = j.list || [];
    return GM.inbox;
  } catch (e) {
    log.info(`  GM fetch error: ${e.message}`);
    GM.inbox = [];
    return [];
  }
}

function gmExtractLink(email) {
  const body = email.mail_body || '';
  // Find verification/confirmation links
  const linkPatterns = [
    /https?:\/\/[^\s"<>]+(?:verify|confirm|activate|validation|email-verification|verify-email|confirm-email|account-confirm)[^\s"<>]*/gi,
    /https?:\/\/[^\s"<>]+(?:token=[^\s"<>]+)/gi,
    /https?:\/\/[^\s"<>]+(?:verification|confirmation)[^\s"<>]*/gi,
    /href=["'](https?:\/\/[^"']*(?:verify|confirm|activate|token)[^"']*)["']/gi,
  ];
  for (const pattern of linkPatterns) {
    const matches = body.match(pattern);
    if (matches && matches.length > 0) {
      return matches[0].replace(/^href=["']/, '').replace(/["']$/, '');
    }
  }
  // Fallback: any https link from the email
  const fallback = body.match(/https?:\/\/[^\s"<>]{10,300}/g);
  if (fallback) {
    // Filter out tracking pixels, images, unsubscribe
    const real = fallback.filter(l => !l.includes('pixel') && !l.includes('image') && !l.includes('track') && !l.includes('unsubscribe') && !l.includes('logo'));
    return real[0] || null;
  }
  return null;
}

// ═══════════════════════════════════════════════════════════
// NAP DATA
// ═══════════════════════════════════════════════════════════

function napData() {
  return {
    username: `meshgryd${crypto.randomBytes(3).toString('hex')}`,
    password: 'Meshgryd2025!Secure',
    email: GM.email || c.email || 'support@meshgrydsystems.com',
    realEmail: c.email || 'support@meshgrydsystems.com',
    phone: c.phone || '+234 813 121 8410',
    business: b.name || 'Meshgryd Systems',
    address: a.formatted || '',
    city: a.city || 'Abuja',
    state: a.state || 'FCT',
    zip: a.postalCode || '900109',
    country: a.country || 'Nigeria',
    website: c.website || 'https://meshgrydsystems.com',
    desc: b.description_medium || '',
    tagline: b.tagline || 'Engineering Intelligent Growth',
    category: napRaw.categories?.primary || 'Software Development Company',
    keywords: 'software development, AI automation, IoT, web development, cloud',
    linkedin: s.linkedin || '',
    twitter: s.twitter || '',
    instagram: s.instagram || '',
    facebook: s.facebook || '',
    hours: 'Mon-Fri 09:00-17:00',
    year: '2025',
    employees: '2-10',
  };
}

function smartValue(placeholder, label, name, type) {
  const d = napData();
  const t = [placeholder, label, name].join(' ').toLowerCase();
  if (t.includes('password') && (t.includes('re') || t.includes('verify') || t.includes('confirm'))) return d.password;
  if (t.includes('password')) return d.password;
  if (t.includes('username') || t.includes('user name')) return d.username;
  if (t.includes('email') || type === 'email') return d.email;
  if (t.includes('phone') || t.includes('tel') || t.includes('mobile') || type === 'tel') return d.phone;
  if (t.includes('whatsapp')) return d.phone;
  if (t.includes('website') || t.includes('url') || t.includes('site')) return d.website;
  if (t.includes('first name') || t.includes('firstname') || t.includes('fname')) return 'Meshgryd';
  if (t.includes('last name') || t.includes('lastname') || t.includes('lname') || t.includes('surname')) return 'Systems';
  if (t.includes('full name') || t.includes('your name') || t.includes('contact person') || t.includes('manager') || t.includes('name')) return 'Meshgryd Systems Team';
  if (t.includes('company') || t.includes('business') || t.includes('organization') || t.includes('listing title')) return d.business;
  if (t.includes('address') || t.includes('street') || t.includes('location')) return d.address;
  if (t.includes('city') || t.includes('town')) return d.city;
  if (t.includes('state') || t.includes('region') || t.includes('province')) return d.state;
  if (t.includes('postal') || t.includes('zip')) return d.zip;
  if (t.includes('country')) return d.country;
  if (t.includes('description') || t.includes('about') || t.includes('details') || t.includes('summary')) return d.desc;
  if (t.includes('tagline') || t.includes('slogan')) return d.tagline;
  if (t.includes('category') || t.includes('industry') || t.includes('sector')) return d.category;
  if (t.includes('keyword') || t.includes('tag')) return d.keywords;
  if (t.includes('hours') || t.includes('timing') || t.includes('open')) return d.hours;
  if (t.includes('founded') || t.includes('established') || t.includes('year')) return d.year;
  if (t.includes('employee') || t.includes('staff') || t.includes('team')) return d.employees;
  if (t.includes('facebook')) return d.facebook;
  if (t.includes('linkedin')) return d.linkedin;
  if (t.includes('twitter') || t.includes('x.com')) return d.twitter;
  if (t.includes('instagram')) return d.instagram;
  if (t.includes('social') || t.includes('profile')) return `${d.linkedin}, ${d.instagram}`;
  if (t.includes('price') || t.includes('cost') || t.includes('rate')) return '$$$';
  return null;
}

// ═══════════════════════════════════════════════════════════
// FORM FILLING
// ═══════════════════════════════════════════════════════════

async function fillAllVisible(page) {
  await page.waitForTimeout(3000);
  const inputs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="image"]):not([type="file"]), textarea, select'))
      .map(el => ({
        tag: el.tagName.toLowerCase(), name: el.name || '', id: el.id || '',
        type: (el.type || '').toLowerCase(), placeholder: (el.placeholder || '').trim(),
        label: (el.closest('label')?.textContent || el.previousElementSibling?.textContent || el.parentElement?.querySelector('label')?.textContent || '').trim(),
        visible: el.offsetParent !== null
      }))
      .filter(el => el.visible);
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
        try { await el.selectOption({ label: val }); filled++; } catch { try { const opts = await el.$$('option'); if (opts.length > 1) { await opts[1].click(); filled++; } } catch {} }
      } else if (tp === 'radio' || tp === 'checkbox') {
        await el.check(); filled++;
      } else {
        await el.fill(val); filled++;
      }
    } catch { continue; }
  }
  return filled;
}

async function clickAny(page, texts) {
  for (const t of texts) {
    for (const tag of ['button', 'a', 'input', 'span', 'div']) {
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
  try { await page.screenshot({ path: resolve(SCREENSHOTS, `${Date.now()}-${safe}.png`), fullPage: false }); } catch {}
}

// ═══════════════════════════════════════════════════════════
// EMAIL VERIFICATION
// ═══════════════════════════════════════════════════════════

async function waitForEmail(page, dirName, maxWait = 30000) {
  log.info(`  📧 Checking temp inbox for verification email...`);
  const start = Date.now();
  while (Date.now() - start < maxWait) {
    await new Promise(r => setTimeout(r, 3000));
    const emails = await gmFetch();
    for (const email of emails) {
      if (email.mail_timestamp * 1000 > GM.timestamp) {
        const subject = email.mail_subject || '';
        const from = email.mail_from || '';
        log.info(`  📨 New email: "${subject}" from ${from}`);

        const link = gmExtractLink(email);
        if (link) {
          log.info(`  🔗 Verification link: ${link}`);
          try {
            await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 15000 });
            await page.waitForTimeout(3000);
            await screenshot(page, `${dirName}-verified`);
            log.info(`  ✅ Verification link opened`);
            return true;
          } catch (e) {
            log.info(`  Failed to open link: ${e.message}`);
          }
        }
      }
    }
  }
  log.info(`  No verification email received in ${maxWait/1000}s`);
  return false;
}

// ═══════════════════════════════════════════════════════════
// SUCCESS CHECKING
// ═══════════════════════════════════════════════════════════

async function checkSuccess(page) {
  const text = await page.evaluate(() => document.body?.innerText?.toLowerCase() || '');
  const ok = ['thank you', 'success', 'created', 'welcome', 'submitted', 'pending review', 'listed', 'live', 'published', 'done', 'complete', 'registration', 'account'];
  const err = ['error', 'invalid', 'already exist', 'taken', 'failed', 'sorry'];
  for (const w of err) if (text.includes(w)) return { success: false, reason: `Page contains "${w}"` };
  for (const w of ok) if (text.includes(w)) return { success: true, reason: `Found "${w}"` };
  return { success: null, reason: 'Unclear — check screenshot' };
}

// ═══════════════════════════════════════════════════════════
// LOGGER
// ═══════════════════════════════════════════════════════════

const slog = [];
function rec(name, status, url, msg, verifyUrl = '') {
  slog.push({ directory:name, status, url, message:msg, verifyUrl, timestamp:new Date().toISOString() });
  const e = status === 'VERIFIED' ? '✅' : status === 'SUBMITTED' ? '📤' : '⚠️';
  log.info(`${e} [${status}] ${name}: ${msg}`);
}
function saveLog() {
  let e = []; if (existsSync(LOG_PATH)) { try { e = JSON.parse(readFileSync(LOG_PATH,'utf8')); } catch {} }
  writeFileSync(LOG_PATH, JSON.stringify([...e, ...slog], null, 2));
}

// ═══════════════════════════════════════════════════════════
// DIRECTORY FLOWS
// ═══════════════════════════════════════════════════════════

async function flowFinelib(page) {
  const d = napData();
  const catId = '560';
  await page.goto(`https://www.finelib.com/signup.php?category_id=${catId}`, { waitUntil:'domcontentloaded', timeout:20000 });
  await screenshot(page, 'finelib-1-signup');
  let f = await fillAllVisible(page);
  log.info(`  Finelib signup: ${f} fields`);

  if (f > 0) {
    await clickAny(page, ['Sign Up', 'Submit', 'Register', 'Create Account']);
    await page.waitForTimeout(5000);
    await screenshot(page, 'finelib-2-post');

    // Check if verification email arrived
    const verified = await waitForEmail(page, 'finelib', 25000);
    if (verified) {
      // Try logging in
      await page.goto(`https://www.finelib.com/signin.php?category_id=${catId}`, { waitUntil:'domcontentloaded', timeout:20000 });
      await page.waitForTimeout(2000);
      await fillAllVisible(page);
      await clickAny(page, ['Sign In', 'Login', 'Log In', 'Submit']);
      await page.waitForTimeout(4000);
      await screenshot(page, 'finelib-3-loggedin');

      // Navigate to add business
      await page.goto(`https://www.finelib.com/add.php?category_id=${catId}`, { waitUntil:'domcontentloaded', timeout:20000 });
      await page.waitForTimeout(3000);
      const bf = await fillAllVisible(page);
      if (bf > 0) {
        await clickAny(page, ['Submit', 'Save', 'Add Business']);
        await page.waitForTimeout(4000);
        await screenshot(page, 'finelib-5-business-added');
        const cs = await checkSuccess(page);
        rec('Finelib Nigeria', cs.success ? 'VERIFIED' : 'SUBMITTED', 'https://www.finelib.com',
          cs.success ? cs.reason : 'Business form submitted, check screenshot',
          `https://www.finelib.com/search.php?q=${encodeURIComponent(d.business)}`);
        return cs.success;
      }
    }
  }
  rec('Finelib Nigeria', 'SUBMITTED', 'https://www.finelib.com/signup.php',
    'Signup submitted, verification pending (check screenshots)',
    `https://www.finelib.com/search.php?q=${encodeURIComponent(d.business)}`);
  return false;
}

async function flowNBW(page) {
  await page.goto('https://www.nigeriabusinessweb.com/user/select-plan', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'nbw-1-plans');

  // Click radio/button for Free
  await clickAny(page, ['Free', '$0', 'Select', 'Choose']);
  await page.waitForTimeout(2000);
  // Click continue
  await clickAny(page, ['Continue', 'Next', 'Proceed', 'Submit']);
  await page.waitForTimeout(3000);
  await screenshot(page, 'nbw-2-form');

  for (let s = 1; s <= 5; s++) {
    const f = await fillAllVisible(page);
    if (f > 0) log.info(`  NBW step ${s}: ${f} fields`);
    await clickAny(page, ['Submit', 'Continue', 'Next', 'Save', 'Register', 'Create', 'Sign Up', 'Proceed']);
    await page.waitForTimeout(4000);
    await screenshot(page, `nbw-s${s+2}`);
    const cs = await checkSuccess(page);
    if (cs.success) {
      rec('NigeriaBusinessWeb', 'VERIFIED', 'https://www.nigeriabusinessweb.com', cs.reason, '');
      return true;
    }
    if (!f) break;
  }
  rec('NigeriaBusinessWeb', 'SUBMITTED', 'https://www.nigeriabusinessweb.com', 'Multi-step form completed, check screenshots');
  return false;
}

async function flowBGuide(page) {
  await page.goto('https://www.businessguide.com.ng/signup-to-list.php', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'bguide-1');
  const f = await fillAllVisible(page);
  if (f > 0) {
    await clickAny(page, ['Submit', 'Register', 'Sign Up', 'Create', 'Join']);
    await page.waitForTimeout(5000);
    await screenshot(page, 'bguide-2');
    const verified = await waitForEmail(page, 'bguide', 25000);
    const cs = await checkSuccess(page);
    rec('Business Guide Nigeria', cs.success || verified ? 'VERIFIED' : 'SUBMITTED',
      'https://www.businessguide.com.ng',
      verified ? 'Email verified' : cs.success ? cs.reason : 'Form submitted',
      '');
  } else {
    rec('Business Guide Nigeria', 'SUBMITTED', 'https://www.businessguide.com.ng', 'No fields visible');
  }
  return false;
}

async function flowOpendi(page) {
  await page.goto('https://service.opendi.co.uk/listings', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(3000);
  await screenshot(page, 'opendi-1');
  let f = await fillAllVisible(page);
  log.info(`  Opendi step 1: ${f} fields`);

  for (let s = 1; s <= 4; s++) {
    if (f > 0) {
      await clickAny(page, ['Submit', 'Next', 'Continue', 'Send', 'Save', 'Finish']);
      await page.waitForTimeout(4000);
      await screenshot(page, `opendi-s${s+1}`);
      const cs = await checkSuccess(page);
      if (cs.success) {
        rec('Opendi', 'VERIFIED', 'https://service.opendi.co.uk/listings', cs.reason, '');
        return true;
      }
      f = await fillAllVisible(page);
      if (f > 0) log.info(`  Opendi step ${s+1}: ${f} fields`);
    } else break;
  }
  rec('Opendi', 'SUBMITTED', 'https://service.opendi.co.uk/listings', 'Multi-step completed, check screenshots');
  return false;
}

async function flowYBLocal(page) {
  await page.goto('https://www.yellowbooks.ng/list-your-business/', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(5000);
  await screenshot(page, 'yblocal-1');
  const f = await fillAllVisible(page);
  log.info(`  YBLocal: ${f} fields`);
  if (f > 0) {
    const ok = await clickAny(page, ['Submit', 'Register', 'Sign Up', 'Create Listing', 'List Business', 'Continue', 'Next', 'Save', 'Get Listed', 'Add Business', 'Join', 'Start']);
    await page.waitForTimeout(5000);
    await screenshot(page, 'yblocal-2');
    const cs = await checkSuccess(page);
    rec('YBLocal', cs.success ? 'VERIFIED' : 'SUBMITTED', 'https://www.yellowbooks.ng',
      cs.success ? cs.reason : 'Form filled, awaiting confirmation', '');
  } else {
    rec('YBLocal', 'SUBMITTED', 'https://www.yellowbooks.ng', 'JS form — 0 visible fields', '');
  }
  return false;
}

async function flowDirNG(page) {
  await page.goto('https://www.directory.org.ng/submit', { waitUntil:'domcontentloaded', timeout:20000 });
  await page.waitForTimeout(4000);
  await screenshot(page, 'dirng-1');
  const f = await fillAllVisible(page);
  if (f > 0) {
    await clickAny(page, ['Submit', 'Register', 'Sign Up']);
    await page.waitForTimeout(4000);
    await screenshot(page, 'dirng-2');
    const cs = await checkSuccess(page);
    rec('Directory NG', cs.success ? 'VERIFIED' : 'SUBMITTED', 'https://www.directory.org.ng',
      cs.success ? cs.reason : 'Check CAPTCHA screenshot', '');
  } else {
    rec('Directory NG', 'SUBMITTED', 'https://www.directory.org.ng', 'Custom CAPTCHA — needs manual', '');
  }
  return false;
}

async function flowNgEX(page) {
  await page.goto('https://ngex.com/bd/register_step1.php', { waitUntil:'networkidle', timeout:30000 });
  await page.waitForTimeout(6000);
  await screenshot(page, 'ngex-1');
  const f = await fillAllVisible(page);
  if (f > 0) {
    await clickAny(page, ['Register', 'Sign Up', 'Continue', 'Next', 'Submit']);
    await page.waitForTimeout(5000);
    await screenshot(page, 'ngex-2');
    const cs = await checkSuccess(page);
    rec('NgEX', cs.success ? 'VERIFIED' : 'SUBMITTED', 'https://ngex.com',
      cs.success ? cs.reason : 'Form submitted', '');
  } else {
    rec('NgEX', 'SUBMITTED', 'https://ngex.com', 'JS SPA — 0 visible fields', '');
  }
  return false;
}

const FLOWS = {
  'Finelib Nigeria': flowFinelib,
  'NigeriaBusinessWeb': flowNBW,
  'Business Guide Nigeria': flowBGuide,
  'Opendi': flowOpendi,
  'YBLocal / YellowBooks': flowYBLocal,
  'Directory NG': flowDirNG,
  'NgEX': flowNgEX,
};

// ═══════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════

async function processDir(browser, d) {
  log.info(`\n━━━ ${d.name} ━━━`);
  log.info(`  ${d.submit_url}`);

  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 }
  });
  const page = await ctx.newPage();

  try {
    page.setDefaultTimeout(30000);
    const flow = FLOWS[d.name];
    if (flow) { await flow(page); }
    else { rec(d.name, 'SUBMITTED', d.submit_url, 'No custom flow — skipped'); }
  } catch (e) {
    log.error(`  Error: ${e.message.slice(0, 150)}`);
    try { await screenshot(page, `${d.name}-error`); } catch {}
    rec(d.name, 'SUBMITTED', d.submit_url, `Error: ${e.message.slice(0, 120)}`);
  } finally {
    await ctx.close().catch(() => {});
  }
}

async function main() {
  log.info('══════════════════════════════════════');
  log.info(' Forge Growth v4 — Email Auto-Verify');
  log.info(` ${b.name} · ${a.city}, ${a.country}`);
  log.info('══════════════════════════════════════');

  // Init temp inbox
  await gmInit();

  let dirs = Object.keys(FLOWS)
    .map(k => (registry.viable_free_directories || []).find(d => d.name === k))
    .filter(Boolean);

  if (ONLY) dirs = dirs.filter(d => d.name.toLowerCase().includes(ONLY.toLowerCase()));
  if (!dirs.length) { log.error(`No match for "${ONLY}"`); process.exit(1); }

  if (DRY_RUN) {
    for (const d of dirs) rec(d.name, 'dry-run', d.submit_url, `Would submit with ${GM.email}`);
    saveLog();
    return;
  }

  log.info(`\nTemp email: ${GM.email}`);
  log.info(`Processing ${dirs.length} directories\n`);

  let browser = await chromium.launch({ headless: !HEADFUL });

  for (const d of dirs) {
    try { await processDir(browser, d); } catch {
      try { await browser.close().catch(() => {}); } catch {}
      browser = await chromium.launch({ headless: !HEADFUL });
      try { await processDir(browser, d); } catch {}
    }
  }

  await browser.close().catch(() => {});
  saveLog();

  const v = slog.filter(e => e.status === 'VERIFIED').length;
  const s = slog.filter(e => e.status === 'SUBMITTED').length;
  log.info(`\n✅ VERIFIED: ${v}  📤 SUBMITTED: ${s}  📸 screenshots/ 📧 ${GM.email}`);
}

main().catch(e => { log.error(e.message); process.exit(1); });
