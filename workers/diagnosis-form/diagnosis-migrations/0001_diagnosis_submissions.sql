-- 운영자 메일의 접수 ID로 대조합니다. 연락처와 신청 내용은 저장하지 않습니다.
CREATE TABLE diagnosis_submissions (
  id TEXT PRIMARY KEY NOT NULL,
  created_at TEXT NOT NULL,
  utm_source TEXT NOT NULL DEFAULT '',
  utm_medium TEXT NOT NULL DEFAULT '',
  utm_content TEXT NOT NULL DEFAULT '',
  utm_campaign TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
