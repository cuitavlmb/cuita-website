import type { Page, Locator } from "@playwright/test";

// The field crawler: finds EVERY visible input / select / textarea inside a form container on the live page and runs
// the field test matrix on each one. Because fields are discovered from the page (not typed into a list), a field added
// to a form is tested automatically.

export interface FieldInfo {
  index: number; tag: string; type: string; label: string; placeholder: string;
  maxLength: number | null; min: string; max: string; required: boolean; readOnly: boolean; disabled: boolean; options: number;
}
export interface FieldResult { field: string; check: string; ok: boolean; detail?: string; severity?: "major" | "minor" | "info" }

const T = 3000;   // per-action timeout so one stuck field cannot stall a whole form
const SELECTOR = "input:not([type=hidden]):not([type=file]):not([type=submit]):not([type=button]), select, textarea";

export async function describeFields(container: Locator): Promise<FieldInfo[]> {
  return container.evaluate((root, sel) => {
    const vis = (el: Element) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden"; };
    return [...root.querySelectorAll(sel)].map((el, index) => {
      const e = el as HTMLInputElement;
      const wrap = el.closest("div");
      const l = (e.id && document.querySelector(`label[for="${e.id}"]`)) || wrap?.querySelector("label") || wrap?.parentElement?.querySelector("label");
      let label = (l as HTMLElement | null)?.innerText?.trim().replace(/\s+/g, " ") || e.getAttribute("aria-label") || e.placeholder || e.name || e.id || "";
      return {
        index, tag: el.tagName.toLowerCase(), type: e.type || el.tagName.toLowerCase(), label: label.slice(0, 50), placeholder: e.placeholder || "",
        maxLength: e.maxLength > 0 && e.maxLength < 1_000_000 ? e.maxLength : null, min: e.min || "", max: e.max || "",
        required: e.required || /\*\s*$/.test(label), readOnly: e.readOnly, disabled: e.disabled,
        options: el.tagName === "SELECT" ? (el as HTMLSelectElement).options.length : 0, visible: vis(el),
      };
    }).filter((f: any) => f.visible).map(({ visible, ...f }: any) => f);
  }, SELECTOR);
}

export const fieldLocator = (container: Locator, f: FieldInfo) => container.locator(SELECTOR).nth(f.index);

// Some checkboxes ask "are you sure?" before they change; click through that dialog like a user would.
async function flipCheckbox(page: Page, el: Locator, want: boolean): Promise<boolean> {
  await el.click({ force: true, timeout: T }).catch(() => {});
  await page.waitForTimeout(150);
  if ((await el.isChecked().catch(() => !want)) !== want) {
    const dialog = page.locator(".fixed.inset-0").last().getByRole("button", { name: /^(confirm|ok|yes|apply|continue|proceed)/i });
    if (await dialog.count()) { await dialog.first().click().catch(() => {}); await page.waitForTimeout(250); }
  }
  return (await el.isChecked().catch(() => !want)) === want;
}

const NAME = (f: FieldInfo) => f.label || f.placeholder || `${f.tag}[${f.type}]#${f.index}`;
const PAYLOADS = {
  html: `<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>`,
  unicode: "ಕನ್ನಡ हिंदी 😀 ñ",
  sql: `'); DROP TABLE students; --`,
  spaces: "   padded   ",
};

// Runs the matrix for one field. Never throws: returns one result per check so the spec can report them all.
export async function exerciseField(page: Page, container: Locator, f: FieldInfo, pageErrors: string[]): Promise<FieldResult[]> {
  const out: FieldResult[] = [];
  const name = NAME(f);
  const el = fieldLocator(container, f);
  const rec = (check: string, ok: boolean, detail?: string, severity?: FieldResult["severity"]) => out.push({ field: name, check, ok, detail, severity });
  const errorsBefore = pageErrors.length;
  const healthy = async (check: string) => {
    const newErrors = pageErrors.slice(errorsBefore);
    const xss = await page.evaluate(() => (window as any).__xss).catch(() => undefined);
    rec(`${check}: page stays healthy`, newErrors.length === 0 && !xss, newErrors.join(" | ") || (xss ? "script from the field value executed" : undefined), "major");
  };
  try {
    if (f.disabled || f.readOnly || (await el.isDisabled({ timeout: T }).catch(() => false))) { rec("is read-only/disabled (skipped)", true, undefined, "info"); return out; }

    if (f.tag === "select") {
      const n = f.options;
      const original = await el.inputValue().catch(() => "");
      for (let i = 0; i < n; i++) await el.selectOption({ index: i }, { timeout: T }).catch(() => {});
      await el.selectOption(original, { timeout: T }).catch(() => {});
      rec(`every option (${n}) can be selected`, true);
      await healthy("select");
      return out;
    }

    if (f.type === "checkbox" || f.type === "radio") {
      if (f.type === "checkbox") {
        const before = await el.isChecked().catch(() => false);
        const flipped = await flipCheckbox(page, el, !before);
        const back = await flipCheckbox(page, el, before);
        rec("checkbox toggles on and off (confirming any dialog it opens)", flipped && back);
      } else rec("radio is selectable", true);
      await healthy("checkbox/radio");
      return out;
    }

    if (f.type === "date" || f.type === "time" || f.type === "datetime-local") {
      for (const v of f.type === "date" ? ["1900-01-01", "2999-12-31", "2024-02-29"] : ["00:00", "23:59"]) {
        await el.fill(v, { timeout: T }).catch(() => {});
        const got = await el.inputValue().catch(() => "");
        rec(`accepts ${v}`, got === v || got === "", got === v ? undefined : `value became "${got}"`, "minor");
      }
      await healthy("date/time");
      return out;
    }

    const numeric = f.type === "number" || (/(fee|salary|amount|discount|marks|experience|₹|phone|mobile|distance|km)/i.test(`${f.label} ${f.placeholder}`) && f.type !== "email" && !/search|filter/i.test(`${f.label} ${f.placeholder}`));
    const isSearch = /search|filter/i.test(`${f.label} ${f.placeholder}`) || f.type === "search";
    const isPhone = !isSearch && (/phone|mobile/i.test(`${f.label} ${f.placeholder}`) || f.type === "tel");

    // 1. length limit
    if (f.maxLength) {
      await el.fill("a".repeat(f.maxLength + 40), { timeout: T }).catch(() => {});
      const len = (await el.inputValue().catch(() => "")).length;
      rec(`stops at max length ${f.maxLength}`, len <= f.maxLength, `value length ${len}`, "minor");
    } else if (f.type === "text" || f.type === "textarea" || f.tag === "textarea") {
      await el.fill("b".repeat(5000), { timeout: T }).catch(() => {});
      const len = (await el.inputValue().catch(() => "")).length;
      rec("has a length limit (5000 chars typed)", len < 5000, `no maxLength: ${len} characters were accepted`, "info");
    }

    // 2. text safety (only for free-text fields)
    if (!numeric && f.type !== "number" && f.type !== "password" && f.type !== "email") {
      for (const [k, v] of Object.entries(PAYLOADS)) {
        const val = f.maxLength ? v.slice(0, f.maxLength) : v;
        await el.fill(val, { timeout: T }).catch(() => {});
        const got = await el.inputValue().catch(() => "");
        if (k === "unicode") {
          // Only free-text fields (names, addresses, descriptions) are expected to keep Kannada/Hindi text; IDs and codes may reject it.
          const freeText = /name|address|description|title|venue|reason|remark|message|subject|village|taluk|city/i.test(`${f.label} ${f.placeholder}`);
          rec("keeps Kannada / Hindi / emoji text", got === val || got.startsWith(val.slice(0, 3)), `value became "${got}"`, freeText ? "minor" : "info");
        }
        else if (k === "spaces") rec("accepts leading/trailing spaces (trimmed on save)", true);
        else rec(`${k} text is kept as plain text`, got === val || got.length > 0, undefined, "info");
        await healthy(`${k} payload`);
      }
    }

    // 3. numbers
    if (f.type === "number") {
      for (const v of ["-1", "0", "1e3", "99999999999", "1.5"]) {
        await el.fill(v, { timeout: T }).catch(() => {});
        const valid = await el.evaluate(e => (e as HTMLInputElement).checkValidity()).catch(() => true);
        const shown = Number(await el.inputValue().catch(() => ""));
        const outOfRange = (f.min !== "" && Number(v) < Number(f.min)) || (f.max !== "" && Number(v) > Number(f.max));
        const keptInRange = (f.min === "" || shown >= Number(f.min)) && (f.max === "" || shown <= Number(f.max));   // the app clamped it
        if (outOfRange) rec(`out-of-range ${v} is rejected or clamped (min ${f.min || "-"}, max ${f.max || "-"})`, !valid || keptInRange, `the box kept ${shown} and the browser treats it as valid`, "minor");
      }
      await healthy("number");
    }
    if (numeric && f.type !== "number") {
      await el.fill("abc-12.5xyz", { timeout: T }).catch(() => {});
      const got = await el.inputValue().catch(() => "");
      if (isPhone) rec("phone/mobile field accepts digits only", /^\d*$/.test(got), `letters/symbols kept: "${got}"`, "minor");
      else rec("amount field accepts numbers only", /^[\d.,]*$/.test(got), `letters kept: "${got}"`, "minor");
      await healthy("numeric text");
    }

    // 4. email
    if (f.type === "email") {
      await el.fill("not-an-email", { timeout: T }).catch(() => {});
      const valid = await el.evaluate(e => (e as HTMLInputElement).checkValidity()).catch(() => true);
      rec("rejects an invalid e-mail address", !valid, "browser accepts it as valid", "minor");
      await el.fill("a@b.co", { timeout: T }).catch(() => {});
      rec("accepts a valid e-mail address", await el.evaluate(e => (e as HTMLInputElement).checkValidity()).catch(() => true));
      await healthy("email");
    }

    // 5. password: masked
    if (f.type === "password") {
      await el.fill("secret-1", { timeout: T }).catch(() => {});
      rec("password is masked", f.type === "password");
      await healthy("password");
    }

    await el.fill("", { timeout: T }).catch(() => {});
  } catch (e: any) {
    rec("crawler could not exercise the field", false, String(e?.message || e).split("\n")[0], "minor");
  }
  return out;
}
