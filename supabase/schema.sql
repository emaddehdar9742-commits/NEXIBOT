-- NEXIBOT v0.2.0 schema. Run once in Supabase SQL Editor.
create table if not exists public.businesses (
  id text primary key,
  name text not null,
  assistant_name text not null default 'نِکسا',
  welcome text not null default 'سلام! چطور می‌توانم کمک کنم؟',
  instructions text not null default '',
  knowledge text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.conversations (
  id text primary key,
  business_id text not null references public.businesses(id) on delete cascade,
  platform text not null,
  external_user_id text not null,
  updated_at timestamptz not null default now()
);
create index if not exists conversations_business_updated_idx on public.conversations(business_id, updated_at desc);
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  conversation_id text not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conversation_created_idx on public.messages(conversation_id, created_at desc);
insert into public.businesses (id,name,assistant_name,welcome,instructions,knowledge)
values ('default','کسب‌وکار من','نِکسا','سلام! خوش آمدید. چطور می‌توانم راهنمایی‌تان کنم؟','با ادب، دقیق و دوستانه پاسخ بده. منظور کاربر را از متن و زمینه مکالمه بفهم. اگر پاسخ را نمی‌دانی، حدس نزن و پیشنهاد بده اپراتور انسانی پیگیری کند.','اطلاعات خدمات، محصولات، قیمت‌ها و ساعات کاری هنوز تکمیل نشده است. در این موارد حدس نزن.')
on conflict (id) do nothing;
-- Keep tables private. The server uses the Supabase service-role key; never expose it in browser code.
alter table public.businesses enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
