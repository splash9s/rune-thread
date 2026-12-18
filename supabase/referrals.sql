-- Rune Thread: invite (referral) rewards. Run once in the SQL editor of project krtzvossvqddhveozcnb,
-- after schema.sql, friends.sql and requests.sql.
--
-- A new player enters an inviter's player ID (friend_code), by hand or from a ?ref= link (js/referral.js).
-- Both players become friends. Rewards arrive as server mail when the new player reaches Lv. 10, 30 and 50,
-- and the inviter gets extra rewards for 1, 3, 5 and 10 invited players who reached Lv. 10.
--
-- Rules (all checked here, never in the game):
--  - Both accounts must be linked to Gmail (not anonymous). No own code, no inviting each other.
--  - A code can be entered once, within 7 days of the account's start and before Base Lv. 10.
--  - An inviter can take at most 3 new invites a day; only their first 20 invites that reach Lv. 10 pay the inviter.
--  - A milestone pays only after some time has passed since the code was entered (Lv. 10: 1 day,
--    Lv. 30: 3 days, Lv. 50: 7 days), so a level written straight into the profile does not pay at once.
--    The level comes from profiles.base_lv, which the game writes on save.

create table if not exists public.referrals (
    invitee_id uuid primary key references auth.users(id) on delete cascade,
    inviter_id uuid not null references auth.users(id) on delete cascade,
    created_at timestamptz not null default now(),
    paid_lv int not null default 0,          -- highest milestone paid: 0, 10, 30 or 50
    counted boolean not null default false,  -- one of the inviter's first 20 invites that reached Lv. 10
    check (invitee_id <> inviter_id)
);
create index if not exists referrals_inviter_idx on public.referrals (inviter_id);

create table if not exists public.referral_tiers (
    inviter_id uuid not null references auth.users(id) on delete cascade,
    tier int not null,
    paid_at timestamptz not null default now(),
    primary key (inviter_id, tier)
);

-- No direct table access: everything goes through the functions below
alter table public.referrals enable row level security;
alter table public.referral_tiers enable row level security;

-- Tunable numbers
create or replace function public.referral_cfg() returns jsonb
language sql immutable as $$
    select jsonb_build_object(
        'enter_days', 7, 'enter_max_lv', 9, 'daily_invites', 3, 'paid_invites', 20,
        'welcome', jsonb_build_object('chest', 'silver'),
        'milestones', jsonb_build_array(
            jsonb_build_object('lv', 10, 'wait_days', 1, 'invitee', jsonb_build_object('diamonds', 500), 'inviter', jsonb_build_object('diamonds', 500)),
            jsonb_build_object('lv', 30, 'wait_days', 3, 'invitee', jsonb_build_object('refiningStones', 2), 'inviter', jsonb_build_object('diamonds', 1000)),
            jsonb_build_object('lv', 50, 'wait_days', 7, 'invitee', jsonb_build_object('chest', 'costume'), 'inviter', jsonb_build_object('diamonds', 2000))
        ),
        'tiers', jsonb_build_array(
            jsonb_build_object('count', 1, 'rewards', jsonb_build_object('chest', 'silver')),
            jsonb_build_object('count', 3, 'rewards', jsonb_build_object('chest', 'gold')),
            jsonb_build_object('count', 5, 'rewards', jsonb_build_object('vipDays', 7)),
            jsonb_build_object('count', 10, 'rewards', jsonb_build_object('chest', 'costume', 'diamonds', 3000))
        )
    )
$$;

create or replace function public.referral_mail(p_to uuid, p_title text, p_message text, p_rewards jsonb) returns void
language sql security definer set search_path = public as $$
    insert into public.mail (recipient_id, title, sender, message, rewards)
    values (p_to, p_title, 'Rune Thread', p_message, p_rewards)
$$;

create or replace function public.referral_is_linked(p_user uuid) returns boolean
language sql stable security definer set search_path = public, auth as $$
    select exists (select 1 from auth.users where id = p_user and not coalesce(is_anonymous, false))
$$;

-- Pays every milestone the invited player has reached (and has waited for), and the inviter's tiers.
create or replace function public.referral_settle(p_invitee uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
    cfg jsonb := public.referral_cfg();
    r public.referrals;
    m jsonb;
    t jsonb;
    lv int;
    who text;
    qualified int;
    n int;
begin
    select * into r from public.referrals where invitee_id = p_invitee for update;
    if not found or r.paid_lv >= 50 then return; end if;
    if not public.referral_is_linked(p_invitee) then return; end if;
    select base_lv, name into lv, who from public.profiles where user_id = p_invitee;
    lv := coalesce(lv, 1);

    for m in select * from jsonb_array_elements(cfg -> 'milestones') loop
        continue when r.paid_lv >= (m ->> 'lv')::int;
        exit when lv < (m ->> 'lv')::int;
        exit when now() - r.created_at < make_interval(days => (m ->> 'wait_days')::int);

        perform public.referral_mail(p_invitee, 'Invite Reward: Lv. ' || (m ->> 'lv'),
            'You reached Lv. ' || (m ->> 'lv') || ' after joining with an invite. Here is your reward!', m -> 'invitee');

        -- The inviter's first 20 invites that reach Lv. 10 are the ones that pay the inviter
        if (m ->> 'lv')::int = 10 then
            select count(*) into n from public.referrals where inviter_id = r.inviter_id and counted;
            r.counted := n < (cfg ->> 'paid_invites')::int;
        end if;
        if r.counted then
            perform public.referral_mail(r.inviter_id, 'Invite Reward: ' || coalesce(who, 'Your friend') || ' Lv. ' || (m ->> 'lv'),
                coalesce(who, 'A player you invited') || ' reached Lv. ' || (m ->> 'lv') || '. Thank you for inviting them!', m -> 'inviter');
        end if;
        r.paid_lv := (m ->> 'lv')::int;
        update public.referrals set paid_lv = r.paid_lv, counted = r.counted where invitee_id = p_invitee;

        -- Inviter tiers: counted invites that reached Lv. 10
        if (m ->> 'lv')::int = 10 and r.counted then
            select count(*) into qualified from public.referrals where inviter_id = r.inviter_id and counted;
            for t in select * from jsonb_array_elements(cfg -> 'tiers') loop
                continue when qualified < (t ->> 'count')::int;
                insert into public.referral_tiers (inviter_id, tier) values (r.inviter_id, (t ->> 'count')::int) on conflict do nothing;
                get diagnostics n = row_count;
                if n > 0 then
                    perform public.referral_mail(r.inviter_id, 'Recruiter Reward: ' || (t ->> 'count') || ' invited',
                        (t ->> 'count') || ' players you invited reached Lv. 10. Here is your recruiter reward!', t -> 'rewards');
                end if;
            end loop;
        end if;
    end loop;
end $$;

-- A new player enters an inviter's player ID
create or replace function public.apply_referral(p_code text) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare
    cfg jsonb := public.referral_cfg();
    me uuid := auth.uid();
    q text := upper(btrim(coalesce(p_code, '')));
    target public.profiles;
    started timestamptz;
    my_lv int;
    today_count int;
begin
    if me is null then raise exception 'Sign in first'; end if;
    if not public.referral_is_linked(me) then raise exception 'Link your Gmail in Settings to use an invite code'; end if;
    if q = '' then raise exception 'Type an invite code'; end if;
    if exists (select 1 from public.referrals where invitee_id = me) then raise exception 'You already used an invite code'; end if;

    select created_at into started from auth.users where id = me;
    if now() - started > make_interval(days => (cfg ->> 'enter_days')::int) then
        raise exception 'Invite codes can only be entered in your first % days', cfg ->> 'enter_days';
    end if;
    select base_lv into my_lv from public.profiles where user_id = me;
    if coalesce(my_lv, 1) > (cfg ->> 'enter_max_lv')::int then
        raise exception 'Invite codes can only be entered before Lv. %', (cfg ->> 'enter_max_lv')::int + 1;
    end if;

    select * into target from public.profiles where friend_code = q;
    if not found then raise exception 'No player has this invite code'; end if;
    if target.user_id = me then raise exception 'That is your own code'; end if;
    if not public.referral_is_linked(target.user_id) then raise exception 'This player has not linked Gmail yet, so their code cannot be used'; end if;
    if exists (select 1 from public.referrals where invitee_id = target.user_id and inviter_id = me) then
        raise exception 'You invited this player, so you cannot use their code';
    end if;

    select count(*) into today_count from public.referrals
        where inviter_id = target.user_id and created_at > now() - interval '1 day';
    if today_count >= (cfg ->> 'daily_invites')::int then
        raise exception 'This player has reached today''s invite limit. Try again tomorrow';
    end if;

    insert into public.referrals (invitee_id, inviter_id) values (me, target.user_id);
    -- Invited players and their inviter are friends straight away
    delete from public.friend_requests where (from_id = me and to_id = target.user_id) or (from_id = target.user_id and to_id = me);
    insert into public.friendships (owner_id, friend_id) values (me, target.user_id) on conflict do nothing;
    insert into public.friendships (owner_id, friend_id) values (target.user_id, me) on conflict do nothing;
    perform public.referral_mail(me, 'Welcome Gift', 'Thanks for joining with ' || target.name || '''s invite! More rewards come at Lv. 10, 30 and 50.', cfg -> 'welcome');
    return jsonb_build_object('inviter', target.name);
end $$;

-- Pays anything that is due: for me as an invited player, and for the players I invited
-- (milestones wait a few days, so a level reached early is paid on a later call)
create or replace function public.referral_tick() returns void
language plpgsql security definer set search_path = public as $$
declare
    me uuid := auth.uid();
    rid uuid;
begin
    if me is null then return; end if;
    perform public.referral_settle(me);
    for rid in select invitee_id from public.referrals where inviter_id = me and paid_lv < 50 loop
        perform public.referral_settle(rid);
    end loop;
end $$;

-- Everything the Invite tab shows
create or replace function public.referral_status() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare
    cfg jsonb := public.referral_cfg();
    me uuid := auth.uid();
    my_code text;
    my_lv int;
    started timestamptz;
    by_name text;
    enter_reason text := '';
begin
    if me is null then raise exception 'Sign in first'; end if;
    select friend_code, base_lv into my_code, my_lv from public.profiles where user_id = me;
    select created_at into started from auth.users where id = me;
    select p.name into by_name from public.referrals r join public.profiles p on p.user_id = r.inviter_id where r.invitee_id = me;

    if by_name is not null then enter_reason := 'used';
    elsif not public.referral_is_linked(me) then enter_reason := 'link';
    elsif now() - started > make_interval(days => (cfg ->> 'enter_days')::int) then enter_reason := 'days';
    elsif coalesce(my_lv, 1) > (cfg ->> 'enter_max_lv')::int then enter_reason := 'level';
    end if;

    return jsonb_build_object(
        'my_code', my_code,
        'linked', public.referral_is_linked(me),
        'referred_by', by_name,
        'can_enter', enter_reason = '',
        'enter_reason', enter_reason,
        'enter_until', started + make_interval(days => (cfg ->> 'enter_days')::int),
        'cfg', cfg,
        'counted', (select count(*) from public.referrals where inviter_id = me and counted),
        'tiers', coalesce((select jsonb_agg(tier order by tier) from public.referral_tiers where inviter_id = me), '[]'::jsonb),
        'invited', coalesce((
            select jsonb_agg(jsonb_build_object(
                'name', p.name, 'base_lv', p.base_lv, 'avatar', p.avatar,
                'paid_lv', r.paid_lv, 'counted', r.counted, 'since', r.created_at) order by r.created_at desc)
            from public.referrals r join public.profiles p on p.user_id = r.invitee_id
            where r.inviter_id = me), '[]'::jsonb)
    );
end $$;

-- Pays a milestone as soon as the game writes a new level (if its waiting time has passed)
create or replace function public.referral_on_level() returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if new.base_lv >= 10 and (tg_op = 'INSERT' or new.base_lv is distinct from old.base_lv) then
        perform public.referral_settle(new.user_id);
    end if;
    return new;
end $$;

drop trigger if exists referral_level on public.profiles;
create trigger referral_level after insert or update of base_lv on public.profiles
    for each row execute function public.referral_on_level();

-- Only the game-facing functions are callable by players
revoke execute on function public.referral_settle(uuid) from public, anon, authenticated;
revoke execute on function public.referral_mail(uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.referral_is_linked(uuid) from public, anon, authenticated;
grant execute on function public.apply_referral(text) to authenticated;
grant execute on function public.referral_tick() to authenticated;
grant execute on function public.referral_status() to authenticated;
