/**
 * Create smoke for every admin form: the FormData a browser sends with only the required fields
 * filled (everything else empty), through the same pipeline saveRow uses
 * (parseRowForm → prepareRow → validateRow), inserted into tables that mirror the live schema's
 * NOT NULL / default / CHECK contract (read from information_schema on 2026-12-03). Enums are text
 * here; their values are covered by validateRow's option check.
 *
 * site_config is left out: it has its own upsert path in saveRow.
 */
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { FIELDS, prepareRow, validateRow, type EditableTable, type Field } from "@/lib/admin-fields";
import { encode, parseRowForm } from "@/lib/form";

const SCHEMA = `
create table projects (id serial primary key, slug text not null unique, title text not null, thesis text not null,
  summary text, kind text not null default 'project', status text not null default 'active', role text,
  team_size int check (team_size is null or team_size > 0), started_on date, ended_on date,
  featured boolean not null default false, position int not null default 0, hero_image_url text, demo_url text, repo_url text,
  check (ended_on is null or started_on is null or ended_on >= started_on));
create table project_sections (id serial primary key, project_id uuid not null, kind text not null, heading text, body_md text,
  position int not null default 0);
create table project_milestones (id serial primary key, project_id uuid not null, label text not null, title text not null,
  body_md text, occurred_on date, reference_url text, position int not null default 0);
create table architecture_diagrams (id serial primary key, project_id uuid not null, title text not null, description text,
  nodes jsonb not null default '[]' check (jsonb_typeof(nodes) = 'array'), edges jsonb not null default '[]' check (jsonb_typeof(edges) = 'array'),
  position int not null default 0, image_url text);
create table technologies (id serial primary key, slug text not null unique, name text not null, category text not null, color text,
  summary_md text, url text, position int not null default 0);
create table articles (id serial primary key, slug text not null unique, title text not null, dek text, body_md text not null default '',
  difficulty text not null default 'working', reading_minutes int, last_reviewed_at timestamptz,
  tested_with jsonb not null default '[]' check (jsonb_typeof(tested_with) = 'array'), position int not null default 0,
  tags text[] not null default '{}', cover_image_url text, video_url text);
create table experiments (id serial primary key, slug text not null unique, title text not null, summary text not null, hypothesis_md text,
  outcome_md text, status text not null default 'running', tags text[] not null default '{}', started_on date, ended_on date,
  position int not null default 0);
create table timeline_entries (id serial primary key, kind text not null default 'work', organisation text not null, title text not null,
  employment_type text, location text, remote boolean not null default false, start_date date not null, end_date date,
  bullets text[] not null default '{}', url text, position int not null default 0, check (end_date is null or end_date >= start_date));
`;
const JSONB = new Set(["nodes", "edges", "tested_with"]);
const TABLES = (Object.keys(FIELDS) as EditableTable[]).filter((t) => t !== "site_config");

/** A value the admin would type into a required field. */
function filled(f: Field): string {
  if (f.type === "select") return f.options![0].value;
  if (f.type === "project") return "00000000-0000-4000-8000-000000000001";
  if (f.type === "date") return "2026-01-01";
  return f.name === "title" || f.name === "name" ? "My First Item" : "x";
}

/** What the browser submits: every rendered input, empty unless required (unchecked boxes are absent). */
function browserForm(table: EditableTable, overrides: Record<string, string> = {}) {
  const fields: Field[] = FIELDS[table];
  const fd = new FormData();
  fd.append("__table", table);
  const booleans = fields.filter((f) => f.type === "checkbox").map((f) => f.name).join(",");
  if (booleans) fd.append("__booleans", booleans);
  for (const f of fields) {
    if (f.type === "checkbox") continue;
    fd.append(encode(f), overrides[f.name] ?? (f.required ? filled(f) : ""));
  }
  return fd;
}

function save(table: EditableTable, fd: FormData, creating = true) {
  const parsed = parseRowForm(fd);
  if (!parsed.ok) throw new Error(parsed.message);
  const row = prepareRow(table, parsed.row, creating);
  // saveRow puts a new item last when Sort order is empty.
  if (row.position === null) row.position = 0;
  return { row, invalid: validateRow(table, row, creating) };
}

let db: PGlite;
async function insert(table: string, row: Record<string, unknown>) {
  const cols = Object.keys(row);
  const values = cols.map((c) => (JSONB.has(c) ? JSON.stringify(row[c]) : row[c]));
  const { rows } = await db.query(`insert into ${table} (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) returning *`, values);
  return rows[0] as Record<string, unknown>;
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SCHEMA);
}, 30_000);

describe("every admin form can create a row with only its required fields filled", () => {
  it.each(TABLES)("%s", async (table) => {
    const { row, invalid } = save(table, browserForm(table));
    expect(invalid).toBeNull();
    await expect(insert(table, row)).resolves.toBeTruthy();
  });
});

describe("what empty fields turn into", () => {
  it("generates the slug from the title, and keeps column defaults", async () => {
    const { row } = save("articles", browserForm("articles", { title: "Hello, World! Ünïcode" }));
    const saved = await insert("articles", row);
    expect(saved).toMatchObject({ slug: "hello-world-unicode", body_md: "", difficulty: "working", tested_with: [], tags: [] });
  });

  it("stores Tested with as a list, one per line", async () => {
    const { row } = save("articles", browserForm("articles", { title: "Tested", tested_with: "Next.js 15.5\n Postgres 17 \n" }));
    expect((await insert("articles", row)).tested_with).toEqual(["Next.js 15.5", "Postgres 17"]);
  });

  it("saves an image-only diagram with no boxes or connections", async () => {
    const { row } = save("architecture_diagrams", browserForm("architecture_diagrams", { image_url: "https://example.com/d.png" }));
    expect(await insert("architecture_diagrams", row)).toMatchObject({ nodes: [], edges: [] });
  });

  it("on update, an emptied slug keeps the current one and an emptied body stores ''", () => {
    const fd = new FormData();
    fd.append("slug", "");
    fd.append("body_md", "");
    fd.append("difficulty", "");
    const { row, invalid } = save("articles", fd, false);
    expect(invalid).toBeNull();
    expect(row).toEqual({ body_md: "", difficulty: "working" });
  });

  it("explains a team size below 1 instead of a database error", () => {
    expect(save("projects", browserForm("projects", { team_size: "0" })).invalid).toBe("Team size must be at least 1.");
  });
});

describe("form rules", () => {
  const all = Object.entries(FIELDS).flatMap(([table, fields]) => (fields as Field[]).map((f) => ({ table, f })));

  it("never hides a required field under Advanced settings", () => {
    expect(all.filter(({ f }) => f.required && f.advanced).map(({ table, f }) => `${table}.${f.name}`)).toEqual([]);
  });

  it("every select default is one of its options", () => {
    for (const { f } of all) if (f.type === "select" && f.default !== undefined) expect(f.options!.map((o) => o.value)).toContain(f.default);
  });
});
