-- Deduplicate any prior multiple feedback rows per (user_id, category), keeping reviewed/latest first
delete from user_feedback a
using (
  select id,
         row_number() over (
           partition by user_id, category
           order by case status when 'reviewed' then 0 else 1 end, created_at desc
         ) as rn
  from user_feedback
) b
where a.id = b.id and b.rn > 1;

create unique index if not exists idx_user_feedback_unique_user_category
  on user_feedback (user_id, category);
