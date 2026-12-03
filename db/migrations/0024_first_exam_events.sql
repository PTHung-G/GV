CREATE TABLE first_exam_events (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stage text NOT NULL CHECK (stage IN (
    'editor_opened', 'request_submitted', 'draft_ready', 'draft_applied', 'exam_downloaded'
  )),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, stage)
);
