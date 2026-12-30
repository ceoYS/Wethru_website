-- 한국 시간 기준으로 공개할 상담 시간만 저장합니다.
CREATE TABLE schedule_weekly (
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  time TEXT NOT NULL CHECK (time GLOB '[0-2][0-9]:[0-5][0-9]' AND time < '24:00'),
  PRIMARY KEY (weekday, time)
) WITHOUT ROWID;

CREATE TABLE schedule_overrides (
  date TEXT NOT NULL CHECK (date IS date(date, '+0 days')),
  time TEXT NOT NULL CHECK (time GLOB '[0-2][0-9]:[0-5][0-9]' AND time < '24:00'),
  status TEXT NOT NULL CHECK (status IN ('available', 'closed')),
  PRIMARY KEY (date, time)
) WITHOUT ROWID;

CREATE TABLE schedule_closed_dates (
  date TEXT NOT NULL PRIMARY KEY CHECK (date IS date(date, '+0 days'))
) WITHOUT ROWID;
