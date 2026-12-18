-- WayTara Charge: base. Schemas, extensions and every fixed list (enum) the app uses.
-- Fresh design for the self-hosted Supabase; nothing here is copied from Supabase Cloud.
--
-- public  = what the app reaches through the API. Every table has row security; writes go through functions.
-- private = helper checks and internal data. Not exposed by the API.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- WayTara staff. Only "admin" may create customers and give the owner role.
create type public.staff_role as enum ('admin', 'engineer', 'support');

-- Roles at a site. "owner" comes from the customer (set by WayTara admin); the others are given by the owner.
create type public.member_role as enum ('owner', 'manager', 'operator', 'viewer', 'unit_admin');

create type public.customer_status as enum ('onboarding', 'active', 'suspended', 'closed');
create type public.site_kind as enum ('mall', 'apartment', 'hotel', 'office', 'it_park', 'hospital', 'restaurant', 'fleet', 'home', 'public', 'other');
-- A part of a site with its own chargers and people: a store in a mall, a flat, a hotel room, an office team.
create type public.unit_kind as enum ('store', 'office', 'flat', 'room', 'floor', 'team');
-- Drivers only find a site on the map after WayTara has checked its papers.
create type public.listing as enum ('private', 'pending_review', 'public');

-- OCPP 1.6 states, plus offline (the hub stopped hearing from it).
create type public.charger_status as enum ('available', 'preparing', 'charging', 'suspended', 'finishing', 'reserved', 'unavailable', 'faulted', 'offline');
-- Set by the site, not by the charger: someone works on it, or it is out of service.
create type public.down_reason as enum ('maintenance', 'broken');
create type public.current_type as enum ('ac', 'dc');
create type public.connector_type as enum ('ccs2', 'type2', 'gbt', 'chademo', 'bharat_ac001', 'bharat_dc001', 'socket_16a', 'type1');
create type public.mount_type as enum ('wall', 'stand');
create type public.facility as enum ('restroom', 'cafe', 'shop', 'food', 'wifi', 'parking', 'drinking_water', 'rest_area', 'air', 'cctv', 'security', 'wheelchair', 'play_area', 'atm');

-- Who a number on a site's list is.
create type public.person_kind as enum ('employee', 'customer', 'resident', 'family', 'guest', 'staff', 'visitor');
-- How a number on the list pays: nothing, the charger's price, a discount, its own price, or once a month on the site's bill.
create type public.price_rule as enum ('free', 'usual', 'percent_off', 'own_price', 'monthly_bill');
-- When the kWh of the list are used up: stop, or go on at the charger's price and pay as any driver.
create type public.after_limit as enum ('stop', 'charger_price');
create type public.request_status as enum ('pending', 'approved', 'declined');

create type public.offer_kind as enum ('percent_off', 'fixed_price', 'free_kwh');
create type public.offer_audience as enum ('everyone', 'unit', 'kind');
create type public.offer_days as enum ('all', 'weekdays', 'weekends');

create type public.session_status as enum ('pending', 'starting', 'charging', 'stopping', 'finished', 'failed');
create type public.start_source as enum ('app', 'team', 'tap', 'rfid', 'booking');
-- Why a charge ended. The hub maps the charger's OCPP stop reason to these.
create type public.stop_reason as enum ('driver', 'full', 'paid_used', 'limit', 'booking', 'power', 'fault', 'unplugged', 'no_start', 'team', 'other');
create type public.pay_method as enum ('wallet', 'upi', 'card', 'netbanking', 'free', 'monthly_bill', 'family', 'autopay');

create type public.booking_kind as enum ('driver', 'site_hold');
create type public.booking_status as enum ('booked', 'started', 'missed', 'cancelled', 'done');

create type public.payment_purpose as enum ('charge', 'topup', 'bill');
create type public.payment_status as enum ('created', 'paid', 'failed', 'cancelled');
create type public.refund_status as enum ('pending', 'done', 'failed');
create type public.wallet_kind as enum ('topup', 'charge', 'refund', 'withdrawal', 'autopay', 'cashback', 'adjustment');
create type public.mandate_status as enum ('pending', 'active', 'refused', 'cancelled');
create type public.bill_status as enum ('open', 'issued', 'paid');
create type public.payout_status as enum ('scheduled', 'processing', 'paid', 'failed');

create type public.report_problem as enum ('start', 'stop', 'broken', 'amount', 'refund', 'other');
create type public.report_status as enum ('open', 'answered', 'closed');

create type public.command_kind as enum ('start', 'stop', 'restart', 'unlock', 'set_limit');
create type public.command_status as enum ('queued', 'sent', 'done', 'failed');

create type public.app_platform as enum ('ios', 'android', 'web');
create type public.notice_kind as enum (
  'charge_started', 'charge_finished', 'charge_stopped', 'booking_reminder', 'booking_missed', 'payment', 'refund',
  'report_answer', 'access_given', 'access_request', 'access_answer', 'charger_down', 'payout', 'team_added'
);
