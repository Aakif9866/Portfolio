/** The 2026-12-03 tested_with migrations against PGlite: dropped NOT NULL, then restored it. */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8");

it("ends with tested_with a NOT NULL jsonb list, backfilling any NULL to []", { timeout: 30_000 }, async () => {
  const db = new PGlite();
  await db.exec(`create table public.articles (id serial primary key, title text not null,
    tested_with jsonb not null default '[]'::jsonb constraint articles_tested_with_is_array check (jsonb_typeof(tested_with) = 'array'))`);
  await db.exec(read("20261203000000_articles_tested_with_nullable.sql"));
  await db.exec("insert into public.articles (title, tested_with) values ('null', null)");
  await db.exec(read("20261203000002_articles_tested_with_not_null.sql"));
  await db.exec(`insert into public.articles (title, tested_with) values ('list', '["Next.js 15.5"]')`);
  const { rows } = await db.query("select title, tested_with from public.articles order by id");
  expect(rows).toEqual([{ title: "null", tested_with: [] }, { title: "list", tested_with: ["Next.js 15.5"] }]);
  await expect(db.exec("insert into public.articles (title, tested_with) values ('x', null)")).rejects.toThrow(/not-null/);
  await expect(db.exec(`insert into public.articles (title, tested_with) values ('x', '"text"')`)).rejects.toThrow(/articles_tested_with_is_array/);
});
