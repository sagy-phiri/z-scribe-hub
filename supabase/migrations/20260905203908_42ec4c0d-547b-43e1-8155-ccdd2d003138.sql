alter table public.autonomous_engine_state
  add column if not exists autonomous_subject_key text,
  add column if not exists continuous_generation boolean not null default true,
  add column if not exists rotation_index integer not null default 0;

update public.autonomous_engine_state set autonomous_subject_key = '__ALL__' where id = 1 and autonomous_subject_key is null;