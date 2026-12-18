import fs from "node:fs";
import path from "node:path";
import { ROOT } from "../helpers/env";

// Static scan of the source: every <input>, <select> and <textarea> element in src/**/*.tsx, with the attributes
// that matter for testing (type, maxLength, min/max, required, placeholder). The coverage gate compares this
// inventory with the form drivers so that a new field can never be added without a test noticing.
export interface SourceField {
  file: string;            // relative to src, forward slashes
  line: number;
  tag: "input" | "select" | "textarea";
  type: string;
  maxLength?: string;
  min?: string;
  max?: string;
  required: boolean;
  placeholder?: string;
}

function walk(dir: string, out: string[] = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith(".tsx")) out.push(p);
  }
  return out;
}

// Returns the text of the JSX opening tag starting at `start` (handles {...} expressions and quoted strings).
function readTag(src: string, start: number): string {
  let depth = 0, quote = "";
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (quote) { if (c === quote && src[i - 1] !== "\\") quote = ""; continue; }
    if (c === '"' || c === "'" || c === "`") { quote = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth === 0) return src.slice(start, i + 1);
  }
  return src.slice(start, start + 300);
}

const attr = (tag: string, name: string): string | undefined => {
  const m = new RegExp(`\\b${name}=(?:"([^"]*)"|\\{([^}]*)\\})`).exec(tag);
  return m ? (m[1] ?? m[2]) : undefined;
};

export function scanSourceFields(): SourceField[] {
  const srcDir = path.join(ROOT, "src");
  const fields: SourceField[] = [];
  for (const file of walk(srcDir)) {
    const src = fs.readFileSync(file, "utf8");
    const re = /<(input|select|textarea)\b/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src))) {
      const tag = readTag(src, m.index);
      const line = src.slice(0, m.index).split("\n").length;
      fields.push({
        file: path.relative(srcDir, file).split(path.sep).join("/"),
        line, tag: m[1] as SourceField["tag"],
        type: attr(tag, "type") ?? (m[1] === "input" ? "text" : m[1]),
        maxLength: attr(tag, "maxLength"), min: attr(tag, "min"), max: attr(tag, "max"),
        required: /\brequired\b/.test(tag), placeholder: attr(tag, "placeholder"),
      });
    }
  }
  return fields;
}
