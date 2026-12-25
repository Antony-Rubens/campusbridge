-- CampusBridge DB inspection queries
-- Run these in the Supabase dashboard: SQL Editor.
-- They are read-only (SELECT only). They do not change data.
-- Do not share DB passwords, connection strings or API keys.

-- 1. Tables and columns: types, defaults, null
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

-- 2. Keys and constraints: primary keys, foreign keys, unique, check
select conrelid::regclass as table_name, conname, pg_get_constraintdef(oid) as definition
from pg_constraint
where connamespace = 'public'::regnamespace
order by 1, 2;

-- 3. RLS policies
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
order by tablename, policyname;

-- 4. Which tables have RLS on
select relname as table_name, relrowsecurity as rls_enabled
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and relkind = 'r'
order by relname;

-- 5. Functions (source code)
select proname, pg_get_functiondef(oid) as definition
from pg_proc
where pronamespace = 'public'::regnamespace
order by proname;

-- 6. Triggers
select event_object_table as table_name, trigger_name,
       action_timing, event_manipulation, action_statement
from information_schema.triggers
where trigger_schema = 'public'
order by 1, 2;

-- 7. ktu_rules: which scheme values exist
select scheme, count(*) as rules
from ktu_rules
group by scheme
order by scheme;

-- 8. Storage bucket policies for the certificates bucket (optional)
select bucket_id, name, cmd, roles, definition
from storage.policies
where bucket_id = 'certificates';
