-- Additive, idempotent indexes & constraints for community exams, matrices, and game rooms.

create index if not exists community_exams_owner_doc_idx
  on community_exams (owner_id, source_doc_id);

create index if not exists exam_matrices_owner_updated_idx
  on exam_matrices (owner_id, updated_at desc);

create index if not exists game_rooms_owner_expires_idx
  on game_rooms (owner_id, expires_at desc);
