-- Same mismatch as 20261203000000 (tested_with): the admin form treats "Article" and "Level" as
-- optional and sends an emptied field as NULL, which skips the column default, so creating an
-- article with either left empty fails. The app (types.ts, articles/[slug]/page.tsx) and
-- article_revisions already accept NULL. Defaults stay for inserts that leave the column out.

alter table public.articles alter column body_md drop not null;
alter table public.articles alter column difficulty drop not null;

-- rollback: update public.articles set body_md = coalesce(body_md, ''), difficulty = coalesce(difficulty, 'working');
--           alter table public.articles alter column body_md set not null, alter column difficulty set not null;
