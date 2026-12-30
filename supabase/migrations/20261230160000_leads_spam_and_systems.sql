-- spam_reason: чому заявка схожа на спам; порожньо — звичайна людина. Заповнює сам сайт (src/lib/spam.ts).
alter table nlocoding.leads add column if not exists spam_reason text;

-- Форма пропонує послугу «systems», а обмеження про неї не знало: така заявка закінчувалась помилкою бази й губилась.
alter table nlocoding.leads drop constraint if exists leads_service_type_check;
alter table nlocoding.leads add constraint leads_service_type_check
  check (service_type is null or service_type in ('mvp', 'automation', 'ai-agents', 'integrations', 'systems', 'other'));
