begin;
create schema if not exists lm;
revoke all on schema lm from public, anon, authenticated;
create table lm.opiniones (
 id int generated always as identity primary key,
 artista text not null, rol text not null, cancion text not null, opinion text not null,
 estado text not null check (estado in ('privada','pendiente','aprobada','rechazada')),
 permiso boolean not null check (permiso = (estado <> 'privada')),
 creada timestamptz default now()
);
create table lm.limites (clave text primary key, vence timestamptz, usos int);
alter table lm.opiniones enable row level security;
alter table lm.limites enable row level security;
create function public.lm_opiniones(token text, accion text, datos jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare resultado jsonb; n int;
begin
 if encode(sha256(convert_to(token,'UTF8')),'hex') is distinct from '__TOKEN_SHA256__' then
  raise insufficient_privilege;
 end if;
 if accion='limite' then
  delete from lm.limites where vence < now();
  insert into lm.limites values(datos->>'clave',now()+interval '10 minutes',1)
   on conflict(clave) do update set usos=lm.limites.usos+1 returning usos into n;
  return to_jsonb(n);
 elsif accion='enviar' then
  insert into lm.opiniones(artista,rol,cancion,opinion,permiso,estado)
  values(datos->>'artista',datos->>'rol',datos->>'cancion',datos->>'opinion',
   (datos->>'permiso')::boolean,case when datos->'permiso'='true'::jsonb then 'pendiente' else 'privada' end);
  return '{"ok":true}';
 elsif accion='moderar' then
  update lm.opiniones set estado=datos->>'estado' where id=(datos->>'id')::int and permiso;
  if not found then return '{"error":"Opinión privada o inexistente."}'; end if;
 elsif accion='publicas' then
  select jsonb_agg(jsonb_build_object('artista',artista,'rol',rol,'cancion',cancion,'opinion',opinion) order by id desc)
   into resultado from lm.opiniones where permiso and estado='aprobada';
  return coalesce(resultado,'[]');
 elsif accion <> 'lista' then raise invalid_parameter_value;
 end if;
 select jsonb_agg(to_jsonb(o) order by id desc) into resultado from lm.opiniones o;
 return coalesce(resultado,'[]');
end $$;
revoke all on function public.lm_opiniones(text,text,jsonb) from public, authenticated;
grant execute on function public.lm_opiniones(text,text,jsonb) to anon;
commit;
