-- Independent synthetic project only. Existing projects with a legacy ledger must skip this bootstrap.
do $$ begin
 if public.jnx_alpha_stage_target() is distinct from 'jnx-alpha-02-synthetic-v1' then raise exception 'Wrong target';end if;
end $$;
create table public.points_claims(user_id uuid, points integer);
create table public.points_bonus(user_id uuid, points integer);
create table public.points_shop_redemptions(user_id uuid, price integer);
alter table public.points_claims enable row level security;
alter table public.points_bonus enable row level security;
alter table public.points_shop_redemptions enable row level security;
revoke all on public.points_claims,public.points_bonus,public.points_shop_redemptions from public,anon,authenticated;
