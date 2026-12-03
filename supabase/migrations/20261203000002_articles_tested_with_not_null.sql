-- Undoes 20261203000000. tested_with is a jsonb list (default '[]', check: must be an array);
-- the real bug was the admin form sending it as text, now a one-per-line list field. The admin
-- never sends NULL for it any more, so the column goes back to NOT NULL.

update public.articles set tested_with = '[]'::jsonb where tested_with is null;
alter table public.articles alter column tested_with set not null;

-- rollback: alter table public.articles alter column tested_with drop not null;
