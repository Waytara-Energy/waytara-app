-- A new kind of notice: a charger a driver asked about ("Notify me") can be used again.
-- On its own, because a new enum value can only be used once the change that adds it is committed.
alter type public.notice_kind add value if not exists 'charger_free';
