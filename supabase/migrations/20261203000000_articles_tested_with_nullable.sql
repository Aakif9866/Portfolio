-- "Tested with" is optional in the admin form (admin-fields.ts) and typed string | null, but the
-- dashboard-created column is NOT NULL, so saving an article without it fails.

alter table public.articles alter column tested_with drop not null;

-- rollback: update public.articles set tested_with = '' where tested_with is null;
--           alter table public.articles alter column tested_with set not null;
