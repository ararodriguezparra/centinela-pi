-- Ejecutar una vez en el editor SQL de Supabase.
create table if not exists public.centinela_state (
  id integer primary key check (id = 1),
  brands jsonb not null,
  findings jsonb not null default '{}',
  runs jsonb not null default '{}'
);
alter table public.centinela_state enable row level security;
revoke all on public.centinela_state from public, anon, authenticated;
grant select, insert, update on public.centinela_state to service_role;

create or replace function public.centinela_apply(mutation jsonb, initial_brands jsonb)
returns integer language plpgsql security invoker set search_path = public as $$
declare
  known jsonb;
  item jsonb;
  link text;
  added integer := 0;
begin
  insert into centinela_state(id,brands) values(1,initial_brands) on conflict do nothing;
  select findings into known from centinela_state where id = 1 for update;
  if mutation->>'type' = 'portfolio' then
    update centinela_state set brands = mutation->'brands' where id = 1;
  else
    for item in select value from jsonb_array_elements(mutation->'items') loop
      link := item->>'url';
      if known ? link then
        item := jsonb_set(item,'{detectedAt}',known->link->'detectedAt');
      else
        added := added + 1;
      end if;
      known := jsonb_set(known,array[link],item);
    end loop;
    update centinela_state set findings = known,
      runs = jsonb_set(runs,array[mutation->>'mode'],mutation->'date') where id = 1;
  end if;
  return added;
end; $$;
revoke all on function public.centinela_apply(jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.centinela_apply(jsonb,jsonb) to service_role;
