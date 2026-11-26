INSERT INTO justgo.venues (id, name) VALUES ('campus', 'Campus');
--> statement-breakpoint
INSERT INTO justgo.challenges (id, level_id, text, subtext, duration_seconds) VALUES
  ('ca-01', 'level-1', 'Say hi to the person sitting next to you before class.', NULL, 300),
  ('ca-02', 'level-1', 'Ask someone whether the seat beside them is free.', NULL, 300),
  ('ca-03', 'level-1', 'Ask a classmate about something you missed in the lecture.', NULL, 300),
  ('ca-04', 'level-1', 'Ask a classmate if they’ve started the assignment yet.', NULL, 300),
  ('ca-05', 'level-1', 'Ask a classmate if they’re ready for the exam.', NULL, 300),
  ('ca-06', 'level-1', 'Ask a classmate if there are any fun events coming up.', NULL, 300),
  ('ca-07', 'level-1', 'Introduce yourself to someone you often see in your class.', NULL, 300),
  ('ca-08', 'level-1', 'Ask someone studying nearby what they’re working on.', NULL, 300),
  ('ca-09', 'level-1', 'Ask someone what they’re studying.', NULL, 300),
  ('ca-10', 'level-1', 'Ask someone for directions to a building on campus.', NULL, 300),
  ('ca-11', 'level-1', 'Ask someone wearing a team or club shirt about it.', NULL, 300),
  ('ca-13', 'level-1', 'Ask someone in the dining hall if you can join their table.', NULL, 300),
  ('ca-14', 'level-1', 'Introduce yourself to someone who lives on your floor.', NULL, 300),
  ('ca-15', 'level-1', 'Stop at a club or event table and ask what it’s about.', NULL, 300),
  ('ca-16', 'level-1', 'Ask someone at a club meeting or event if it’s their first time.', NULL, 300);
--> statement-breakpoint
INSERT INTO justgo.venue_cards (id, venue_id, position, challenge_id) VALUES
  ('CA-01', 'campus', 1, 'ca-01'),
  ('CA-02', 'campus', 2, 'ca-02'),
  ('CA-03', 'campus', 3, 'ca-03'),
  ('CA-04', 'campus', 4, 'ca-04'),
  ('CA-05', 'campus', 5, 'ca-05'),
  ('CA-06', 'campus', 6, 'ca-06'),
  ('CA-07', 'campus', 7, 'ca-07'),
  ('CA-08', 'campus', 8, 'ca-08'),
  ('CA-09', 'campus', 9, 'ca-09'),
  ('CA-10', 'campus', 10, 'ca-10'),
  ('CA-11', 'campus', 11, 'ca-11'),
  ('CA-12', 'campus', 12, 'pk-08'),
  ('CA-13', 'campus', 13, 'ca-13'),
  ('CA-14', 'campus', 14, 'ca-14'),
  ('CA-15', 'campus', 15, 'ca-15'),
  ('CA-16', 'campus', 16, 'ca-16');
