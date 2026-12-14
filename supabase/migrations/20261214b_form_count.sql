-- How many times a form has been made for this ticket (capped in the `form` function).
alter table public.tickets add column form_count integer not null default 0;
