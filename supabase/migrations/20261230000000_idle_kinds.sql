-- Two new kinds of notice, for a car left plugged in: one to its driver, one to the site's team.
-- On their own, because a new enum value can only be used once the change that adds it is committed.
alter type public.notice_kind add value if not exists 'car_idle';
alter type public.notice_kind add value if not exists 'car_idle_site';
