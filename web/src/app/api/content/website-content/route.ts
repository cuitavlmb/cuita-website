import { dbError, safeMessage } from "@/lib/dbErrors";
import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import pool from "@/lib/db";
import { defaultWebsiteContent } from "@/config/websiteDefaults";
import type { WebsiteContent, HeroSection, InstitutionStage, LeadershipMember, WhyChooseUsItem, ContactInfo, BrandingInfo } from "@/context/WebsiteContentContext";

// This route reads/writes live DB state on every request — never let Next's
// route cache, a browser, or a proxy in front of it serve a stale response
// (this is the difference between "the edit saved" and "the edit shows up").
export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

const KEY = "website_content";


async function ensureTable() {
  await pool.query(`CREATE TABLE IF NOT EXISTS system_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
}

async function readContent(): Promise<WebsiteContent> {
  await ensureTable();
  const r = await pool.query(`SELECT value FROM system_settings WHERE key=$1`, [KEY]);
  if (r.rows.length === 0) {
    await pool.query(`INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING`, [KEY, JSON.stringify(defaultWebsiteContent())]);
    return defaultWebsiteContent();
  }
  try {
    return JSON.parse((r.rows[0] as any).value) as WebsiteContent;
  } catch {
    return defaultWebsiteContent();
  }
}

async function writeContent(content: WebsiteContent) {
  await pool.query(
    `INSERT INTO system_settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`,
    [KEY, JSON.stringify(content)]
  );
}

// Deletes an uploaded image file from disk if `oldUrl` points at our own
// uploads/ folder — never touches the shipped seed images under /images/*.png.
// Accepts both the current URL format (/api/content/uploads/<file>, served by
// a Route Handler) and the old one (/images/uploads/<file>, served directly
// from /public) so photos uploaded before that change still get cleaned up.
async function deleteIfUploaded(oldUrl: string | null | undefined) {
  if (!oldUrl) return;
  let fileName: string | null = null;
  if (oldUrl.startsWith("/api/content/uploads/")) fileName = oldUrl.slice("/api/content/uploads/".length);
  else if (oldUrl.startsWith("/images/uploads/")) fileName = oldUrl.slice("/images/uploads/".length);
  if (!fileName) return;
  // a plain file name only: no folders, no "..", no odd characters
  if (!/^[A-Za-z0-9._-]+$/.test(fileName) || fileName.includes("..")) return;

  const uploadsRoot = path.resolve(process.cwd(), "public", "images", "uploads");
  const filePath = path.resolve(uploadsRoot, fileName);
  if (!filePath.startsWith(uploadsRoot + path.sep)) return;
  try {
    await fs.unlink(filePath);
  } catch {
    /* already gone — nothing to clean up */
  }
}

export async function GET() {
  try {
    const content = await readContent();
    return NextResponse.json({ content }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    return NextResponse.json({ content: defaultWebsiteContent(), error: safeMessage(e) }, { headers: NO_STORE_HEADERS });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const { action, payload } = await req.json();
    const content = await readContent();

    switch (action) {
      case "updateBranding": {
        content.branding = { ...content.branding, ...(payload as Partial<BrandingInfo>) };
        break;
      }
      case "updateAboutSection": {
        const { title, text } = payload as { title: string; text: string };
        content.aboutTitle = title;
        content.aboutText = text;
        break;
      }
      case "updateHeroCaption": {
        const { index, caption } = payload as { index: number; caption: string };
        content.heroCaptions = content.heroCaptions.map((c, i) => (i === index ? caption : c));
        break;
      }
      case "updateHero": {
        content.hero = { ...content.hero, ...(payload as Partial<HeroSection>) };
        break;
      }
      case "addHeroStat": {
        content.hero.stats = [...content.hero.stats, payload as { label: string; value: string }];
        break;
      }
      case "updateHeroStat": {
        const { index, stat } = payload as { index: number; stat: { label: string; value: string } };
        content.hero.stats = content.hero.stats.map((s, i) => (i === index ? stat : s));
        break;
      }
      case "deleteHeroStat": {
        const { index } = payload as { index: number };
        content.hero.stats = content.hero.stats.filter((_, i) => i !== index);
        break;
      }
      case "updateLogo": {
        const { logo } = payload as { logo: string | null };
        await deleteIfUploaded(content.assets.logo);
        content.assets.logo = logo;
        break;
      }
      case "updatePhoto": {
        const { index, url } = payload as { index: number; url: string };
        await deleteIfUploaded(content.assets.photos[index]);
        content.assets.photos = content.assets.photos.map((p, i) => (i === index ? url : p));
        break;
      }
      case "deletePhoto": {
        const { index } = payload as { index: number };
        await deleteIfUploaded(content.assets.photos[index]);
        content.assets.photos = content.assets.photos.map((p, i) => (i === index ? "" : p));
        break;
      }
      case "updateInstitutionsSection": {
        const { title, subtitle } = payload as { title: string; subtitle: string };
        content.institutionsTitle = title;
        content.institutionsSubtitle = subtitle;
        break;
      }
      case "updateInstitution": {
        const { id, data } = payload as { id: string; data: Partial<InstitutionStage> };
        content.institutions = content.institutions.map((inst) => (inst.id === id ? { ...inst, ...data } : inst));
        break;
      }
      case "updateLeadershipSection": {
        const { title, subtitle } = payload as { title: string; subtitle: string };
        content.leadershipTitle = title;
        content.leadershipSubtitle = subtitle;
        break;
      }
      case "updateLeadershipMember": {
        const { id, data } = payload as { id: string; data: Partial<LeadershipMember> };
        const existing = content.leadership.find((m) => m.id === id);
        if (data.photo !== undefined && data.photo !== existing?.photo) await deleteIfUploaded(existing?.photo);
        content.leadership = content.leadership.map((m) => (m.id === id ? { ...m, ...data } : m));
        break;
      }
      case "addLeadershipMember": {
        const { name, title, bio, phone, photo } = payload as { name: string; title: string; bio: string; phone?: string; photo?: string | null };
        const newMember: LeadershipMember = { id: crypto.randomUUID(), name, title, bio, phone, photo: photo ?? null };
        content.leadership = [...content.leadership, newMember];
        break;
      }
      case "deleteLeadershipMember": {
        const { id } = payload as { id: string };
        const existing = content.leadership.find((m) => m.id === id);
        await deleteIfUploaded(existing?.photo);
        content.leadership = content.leadership.filter((m) => m.id !== id);
        break;
      }
      case "updateWhyChooseUsSection": {
        const { title, subtitle } = payload as { title: string; subtitle: string };
        content.whyChooseUsTitle = title;
        content.whyChooseUsSubtitle = subtitle;
        break;
      }
      case "updateWhyChooseUsItem": {
        const { id, data } = payload as { id: string; data: Partial<WhyChooseUsItem> };
        content.whyChooseUs = content.whyChooseUs.map((item) => (item.id === id ? { ...item, ...data } : item));
        break;
      }
      case "updateContactSection": {
        const { title, subtitle } = payload as { title: string; subtitle: string };
        content.contactTitle = title;
        content.contactSubtitle = subtitle;
        break;
      }
      case "updateContactInfo": {
        content.contact = { ...content.contact, ...(payload as Partial<ContactInfo>) };
        break;
      }
      default:
        return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }

    await writeContent(content);
    return NextResponse.json({ content }, { headers: NO_STORE_HEADERS });
  } catch (e: any) {
    return dbError(e);
  }
}
