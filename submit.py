#!/usr/bin/env python3
"""
Forge Growth Directory Automation Engine
=========================================
Auto-submits business NAP data to free directories using Bright Data Scraping Browser.

Usage:
  # First, set your Bright Data credentials:
  export BRD_AUTH="brd-customer-XXXX-zone-YYYY:password"

  # Phase 2 — Submit to all automatable directories:
  python3 submit.py --nap nap-business.json --registry directory-registry.json

  # Phase 2 — Dry run (shows what WOULD be submitted without actually submitting):
  python3 submit.py --nap nap-business.json --registry directory-registry.json --dry-run

  # Phase 2 — Submit to a single directory for testing:
  python3 submit.py --nap nap-business.json --registry directory-registry.json --only "Finelib Nigeria"

  # Phase 3 — Verify all submitted listings:
  python3 submit.py --nap nap-business.json --registry directory-registry.json --verify

Requirements:
  pip3 install playwright
  playwright install chromium
"""

import asyncio
import json
import os
import sys
import argparse
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Any

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    handlers=[logging.StreamHandler()]
)
logger = logging.getLogger("forgrowth-automation")

AUTH = os.environ.get("BRD_AUTH", "SBR_ZONE_FULL_USERNAME:SBR_ZONE_PASSWORD")
ENDPOINT = "wss://brd.superproxy.io:9222"


class BusinessNAP:
    """Parsed NAP data from nap-business.json"""

    def __init__(self, data: dict):
        self.data = data
        b = data.get("business", {})
        c = data.get("contact", {})
        a = data.get("address", {})
        h = data.get("hours", {})
        s = data.get("social", {})

        self.name = b.get("name", "")
        self.tagline = b.get("tagline", "")
        self.description_short = b.get("description_short", "")
        self.description_medium = b.get("description_medium", "")
        self.description_long = b.get("description_long", "")
        self.year_founded = b.get("yearFounded", "")
        self.email = c.get("email", "")
        self.phone = c.get("phone", "")
        self.phone_raw = c.get("phoneRaw", "")
        self.whatsapp = c.get("whatsapp", "")
        self.website = c.get("website", "")
        self.street = a.get("street", "")
        self.city = a.get("city", "")
        self.state = a.get("state", "")
        self.postal = a.get("postalCode", "")
        self.country = a.get("country", "")
        self.country_code = a.get("countryCode", "")
        self.formatted_address = a.get("formatted", "")
        self.geo_lat = a.get("geo", {}).get("latitude", "")
        self.geo_lng = a.get("geo", {}).get("longitude", "")
        self.primary_category = data.get("categories", {}).get("primary", "")
        self.secondary_categories = data.get("categories", {}).get("secondary", [])
        self.services = data.get("services", [])
        self.linkedin = s.get("linkedin", "")
        self.twitter = s.get("twitter", "")
        self.instagram = s.get("instagram", "")
        self.facebook = s.get("facebook", "")

        # Build weekday hours string
        hours_data = data.get("hours", {})
        self.hours_text = ""
        days_map = {"monday": "Mon", "tuesday": "Tue", "wednesday": "Wed", "thursday": "Thu", "friday": "Fri"}
        day_ranges = []
        for day_key, label in days_map.items():
            day = hours_data.get(day_key)
            if day and day.get("open") and day.get("close"):
                day_ranges.append(f"{label} {day['open']}-{day['close']}")
        self.hours_text = ", ".join(day_ranges)

    def get(self, field: str) -> str:
        """Map a field name to the actual value."""
        mapping = {
            "business_name": self.name,
            "company_name": self.name,
            "name": self.name,
            "organization_name": self.name,
            "title": self.name,
            "full_name": self.name,
            "fname": "Meshgryd",
            "lname": "Systems",
            "first_name": "Meshgryd",
            "last_name": "Systems",
            "contact_name": "Meshgryd Systems Team",
            "tagline": self.tagline,
            "slogan": self.tagline,
            "postfix": "Ltd",
            "description": self.description_medium,
            "phone": self.phone,
            "telephone": self.phone,
            "whatsapp": self.whatsapp,
            "email": self.email,
            "password": "Meshgryd2025!Secure",
            "password_verify": "Meshgryd2025!Secure",
            "re_password": "Meshgryd2025!Secure",
            "passverif": "Meshgryd2025!Secure",
            "username": "meshgrydsystems",
            "website": self.website,
            "address": self.formatted_address,
            "street_address": self.street,
            "company_address": self.formatted_address,
            "business_address": self.formatted_address,
            "city": self.city,
            "state": self.state,
            "region": self.state,
            "postal": self.postal,
            "zip": self.postal,
            "country": self.country,
            "country_code": "NG",
            "category": self.primary_category,
            "keywords": "software development, AI automation, IoT, web development, cloud consulting",
            "year_established": str(self.year_founded),
            "number_of_employees": "2-10",
            "business_hours": self.hours_text,
            "work_hours": self.hours_text,
            "salutation": "Mr",
            "gender": "male",
            "contact_me_by": "email",
            "terms": "on",
            "cond": "on",
            "social_links": f"{self.linkedin}\n{self.twitter}\n{self.instagram}",
            "social_networks": f"{self.linkedin}, {self.twitter}, {self.instagram}",
            "video_url": "",
            "price_range": "$$$",
            "listing_type": "Business",
            "subscription_plan": "Basic",
            "amenities": "",
            "time_zone": "Africa/Lagos",
            "fax": "",
            "registration_vat_number": "BN 8670436",
            "google_maps_location": "9.058, 7.487",
            "contact_person": "Meshgryd Systems Team",
            "photos": "",
            "products": "Custom Software Development, AI Automation Systems, IoT Integration, Web Development",
            "logo": "",
            "cover_image": "",
            "gallery": "",
            "images": "",
        }
        return mapping.get(field, "")


class SubmissionLogger:
    """Tracks what was submitted where."""

    def __init__(self):
        self.log: List[Dict] = []
        self.output_path = None

    def record(self, directory_name: str, status: str, url: str = "", message: str = ""):
        entry = {
            "directory": directory_name,
            "status": status,  # submitted, failed, skipped, verified
            "url": url,
            "message": message,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        self.log.append(entry)
        logger.info(f"[{status.upper()}] {directory_name}: {message}")

    def save(self, path: str = "submission-log.json"):
        self.output_path = os.path.join(os.path.dirname(__file__), path)
        existing = []
        if os.path.exists(self.output_path):
            with open(self.output_path) as f:
                existing = json.load(f)
        merged = existing + self.log
        with open(self.output_path, "w") as f:
            json.dump(merged, f, indent=2)
        logger.info(f"Log saved to {self.output_path} — {len(self.log)} new entries")

    def summary(self):
        counts = {"submitted": 0, "failed": 0, "skipped": 0, "verified": 0}
        for entry in self.log:
            s = entry.get("status", "unknown")
            if s in counts:
                counts[s] += 1
        return counts


class DirectorySubmitter:
    """The core automation engine — submits NAP to a single directory."""

    def __init__(self, nap: BusinessNAP):
        self.nap = nap

    async def connect_browser(self):
        """Connect to Bright Data Scraping Browser."""
        from playwright.async_api import async_playwright
        self.pw = await async_playwright().start()
        if AUTH == "SBR_ZONE_FULL_USERNAME:SBR_ZONE_PASSWORD":
            raise RuntimeError(
                "Set BRD_AUTH environment variable. "
                "Get your credentials from: https://brightdata.com/cp/zones"
            )
        url = f"wss://{AUTH}@brd.superproxy.io:9222"
        logger.info("Connecting to Bright Data Scraping Browser...")
        self.browser = await self.pw.chromium.connect_over_cdp(url)
        self.context = await self.browser.new_context()
        self.page = await self.context.new_page()
        self.cdp = await self.page.context.new_cdp_session(self.page)
        logger.info("Connected.")

    async def disconnect(self):
        if hasattr(self, "browser"):
            await self.browser.close()
        if hasattr(self, "pw"):
            await self.pw.stop()

    async def handle_captcha(self, timeout: int = 15000):
        """Let Bright Data's built-in CAPTCHA solver handle captcha."""
        try:
            result = await self.cdp.send("Captcha.waitForSolve", {
                "detectTimeout": timeout
            })
            status = result.get("status", "unknown")
            logger.info(f"CAPTCHA status: {status}")
            return status == "solved"
        except Exception:
            logger.info("No CAPTCHA detected or solver timed out.")
            return True

    async def fill_generic_form(self, directory: dict) -> bool:
        """Generic form filler — tries common selectors for known field types."""
        submit_url = directory.get("submit_url", "")
        logger.info(f"Navigating to {submit_url}")
        try:
            await self.page.goto(submit_url, timeout=60000, wait_until="domcontentloaded")
        except Exception as e:
            logger.warning(f"Navigation issue: {e}")

        await asyncio.sleep(3)
        await self.handle_captcha()

        fields = directory.get("fields", [])
        filled = 0
        for field_info in fields:
            field_name = field_info.get("name", "")
            field_type = field_info.get("type", "text")
            value = self.nap.get(field_name)
            if not value:
                continue

            # Try multiple selector strategies
            selectors_to_try = [
                f"input[name='{field_name}']",
                f"input[id='{field_name}']",
                f"textarea[name='{field_name}']",
                f"textarea[id='{field_name}']",
                f"select[name='{field_name}']",
                f"select[id='{field_name}']",
                f"input[placeholder*='{field_info.get('label', '')[:20]}' i]",
                f"#{field_name}",
            ]

            for selector in selectors_to_try:
                try:
                    el = await self.page.query_selector(selector)
                    if el:
                        if field_type in ("select",):
                            await el.select_option(label=value)
                        elif field_type == "checkbox":
                            await el.check()
                        elif field_type == "radio":
                            await el.check()
                        else:
                            await el.fill(value)
                        filled += 1
                        break
                except Exception:
                    continue

        logger.info(f"Filled {filled}/{len(fields)} form fields")

        # Try to find and click submit button
        submit_selectors = [
            "button[type='submit']",
            "input[type='submit']",
            "button:has-text('Submit')",
            "button:has-text('Register')",
            "button:has-text('Save')",
            "button:has-text('Create')",
            "button:has-text('Continue')",
            "button:has-text('Next')",
            "a:has-text('Submit')",
        ]
        for selector in submit_selectors:
            try:
                btn = await self.page.query_selector(selector)
                if btn:
                    await btn.click()
                    logger.info(f"Clicked submit button: {selector}")
                    await asyncio.sleep(3)
                    return True
            except Exception:
                continue

        return filled > 0

    async def submit_finelib(self, directory: dict) -> bool:
        """Finelib special case — navigate by city then category."""
        await self.page.goto("https://www.finelib.com/cities", timeout=30000, wait_until="domcontentloaded")
        await asyncio.sleep(2)
        # Click Abuja
        try:
            await self.page.click("a:has-text('Abuja')", timeout=5000)
        except Exception:
            try:
                await self.page.click("a:has-text('FCT')", timeout=5000)
            except Exception:
                logger.warning("Could not find Abuja link in Finelib cities")
        await asyncio.sleep(2)
        # Now fill the form (form appears after city+category selection)
        await self.fill_generic_form(directory)
        return True


async def run_phase2(nap_path: str, registry_path: str, dry_run: bool = False, only: str = ""):
    """Phase 2: Submit to all automatable directories."""
    with open(nap_path) as f:
        nap = BusinessNAP(json.load(f))
    with open(registry_path) as f:
        registry = json.load(f)

    logger.info(f"Business: {nap.name} | Phone: {nap.phone} | City: {nap.city}")
    logger.info(f"Total directories in registry: {registry['metadata']['total_directories_scanned']}")
    logger.info(f"Viable free directories: {registry['metadata']['viable_free']}")

    viable = registry.get("viable_free_directories", [])
    auto_dirs = [d for d in viable if d.get("auto_submit")]

    if only:
        auto_dirs = [d for d in auto_dirs if only.lower() in d.get("name", "").lower()]
        if not auto_dirs:
            logger.error(f"No matching directory found for '{only}'")
            return

    logger.info(f"Directories to auto-submit: {len(auto_dirs)}")
    logger.info(f"Dry run: {dry_run}")

    slog = SubmissionLogger()

    if len(auto_dirs) == 0 or dry_run:
        for d in auto_dirs:
            slog.record(d["name"], "skipped" if dry_run else "dry-run", d.get("submit_url", ""),
                       "Would submit: " + d.get("auto_strategy", "generic form fill"))
        slog.save("submission-log.json")
        return

    submitter = DirectorySubmitter(nap)
    await submitter.connect_browser()

    for d in auto_dirs:
        name = d.get("name", "Unknown")
        submit_url = d.get("submit_url", "")
        logger.info(f"\n{'='*60}\nProcessing: {name}\n{'='*60}")

        try:
            success = await submitter.fill_generic_form(d)
            if success:
                slog.record(name, "submitted", submit_url, f"Form filled successfully")
            else:
                slog.record(name, "failed", submit_url, "Could not fill/submit form")
        except Exception as e:
            slog.record(name, "failed", submit_url, str(e)[:200])

    await submitter.disconnect()
    slog.save("submission-log.json")
    summary = slog.summary()
    logger.info(f"\n{'='*60}")
    logger.info(f"PHASE 2 COMPLETE — Submitted: {summary['submitted']} | Failed: {summary['failed']} | Skipped: {summary['skipped']}")
    logger.info(f"{'='*60}")


async def run_phase3(nap_path: str, registry_path: str):
    """Phase 3: Verify NAP consistency across directories."""
    logger.info("=" * 60)
    logger.info("PHASE 3 — Verifying NAP consistency...")
    logger.info("=" * 60)

    with open(nap_path) as f:
        nap = BusinessNAP(json.load(f))
    with open(registry_path) as f:
        registry = json.load(f)

    slog = SubmissionLogger()

    # Check each viable directory for NAP consistency
    viable = registry.get("viable_free_directories", [])
    for d in viable:
        name = d.get("name", "Unknown")
        search_url = d.get("url", "")
        message = (
            f"Manual verification needed: Search for '{nap.name}' on {search_url}"
        )
        slog.record(name, "skipped", search_url, message)

    slog.save("verification-log.json")
    logger.info(f"Verification log saved to verification-log.json")
    logger.info(f"Please manually verify: Google search 'site:{nap.name.lower().replace(' ', '')}.com {nap.name}'")


def main():
    parser = argparse.ArgumentParser(
        description="Forge Growth Directory Automation Engine",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python3 submit.py --nap nap-business.json --registry directory-registry.json
  python3 submit.py --nap nap-business.json --registry directory-registry.json --dry-run
  python3 submit.py --nap nap-business.json --registry directory-registry.json --only "Finelib"
  python3 submit.py --nap nap-business.json --registry directory-registry.json --verify
        """
    )
    parser.add_argument("--nap", default="nap-business.json", help="Path to NAP JSON")
    parser.add_argument("--registry", default="directory-registry.json", help="Path to directory registry")
    parser.add_argument("--dry-run", action="store_true", help="Show what would be submitted without actually submitting")
    parser.add_argument("--only", default="", help="Submit to a single directory (partial name match)")
    parser.add_argument("--verify", action="store_true", help="Run Phase 3 verification audit")
    args = parser.parse_args()

    base = Path(args.nap).parent if Path(args.nap).parent != Path(".") else Path(__file__).parent
    nap_full = Path(args.nap) if Path(args.nap).is_absolute() else base / args.nap
    registry_full = Path(args.registry) if Path(args.registry).is_absolute() else base / args.registry

    if not nap_full.exists():
        logger.error(f"NAP file not found: {nap_full}")
        sys.exit(1)
    if not registry_full.exists():
        logger.error(f"Registry file not found: {registry_full}")
        sys.exit(1)

    if args.verify:
        asyncio.run(run_phase3(str(nap_full), str(registry_full)))
    else:
        asyncio.run(run_phase2(str(nap_full), str(registry_full), args.dry_run, args.only))

    print("\nNext steps:")
    print("  Tier 1 (manual): Google Business Profile, Facebook, LinkedIn, Apple Maps, Bing Places")
    print("  Tier 2 (auto):    Run this script — it handles the automatable Nigerian directories")
    print("  Tier 3 (manual):  Yelp, Trustpilot, Crunchbase — do these manually for best results")
    print("  Tier 4 (auto):    Opendi, Brownbook, 2FindLocal, CallupContact — auto-handled")
    print(f"\n  Check submission-log.json for results.")


if __name__ == "__main__":
    main()
