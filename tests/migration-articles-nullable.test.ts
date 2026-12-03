/** The 2026-12-03 article migrations against PGlite: optional admin fields accept NULL, defaults stay. */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

const read = (f: string) => readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), "utf8");

it("lets the admin save an article with Article, Level and Tested with left empty", { timeout: 30_000 }, async () => {
  const db = new PGlite();
  await db.exec(`create type article_difficulty as enum ('intro', 'working', 'deep');
    create table public.articles (id serial primary key, title text not null,
      body_md text not null default '', difficulty article_difficulty not null default 'working', tested_with text not null)`);
  const insert = "insert into public.articles (title, body_md, difficulty, tested_with) values ('t', null, null, null)";
  await expect(db.exec(insert)).rejects.toThrow(/not-null/);
  await db.exec(read("20261203000000_articles_tested_with_nullable.sql"));
  await db.exec(read("20261203000001_articles_optional_fields_nullable.sql"));
  await db.exec(insert);
  await db.exec("insert into public.articles (title, tested_with) values ('defaults', null)");
  const { rows } = await db.query("select title, body_md, difficulty from public.articles order by id");
  expect(rows).toEqual([{ title: "t", body_md: null, difficulty: null }, { title: "defaults", body_md: "", difficulty: "working" }]);
});
