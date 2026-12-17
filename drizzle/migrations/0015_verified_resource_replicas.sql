-- Private receipt for a version that was read back from both providers and hashed.
-- Use the immutable GitHub locator, never a mutable resource/file id alone.
create table if not exists public.resource_asset_replicas (
  github_locator text primary key check (length(github_locator) between 6 and 1200),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  size_bytes bigint not null check (size_bytes > 0),
  gitlab_project_id bigint not null check (gitlab_project_id > 0),
  gitlab_package text not null check (gitlab_package = 'vektario-backup'),
  gitlab_object text not null check (gitlab_object = 'asset.bin'),
  verified_at timestamptz not null default now()
);
alter table public.resource_asset_replicas enable row level security;
revoke all on table public.resource_asset_replicas from public, anon, authenticated;
grant select, insert on table public.resource_asset_replicas to service_role;
