INSERT INTO justgo.venues (id, name) VALUES ('transit', 'Transit');
--> statement-breakpoint
INSERT INTO justgo.challenges (id, level_id, text, subtext) VALUES
  ('tr-01', 'level-1', 'Say hi to someone waiting at your bus stop.', NULL),
  ('tr-02', 'level-1', 'Ask someone at the bus stop if the bus has come by yet.', NULL),
  ('tr-03', 'level-1', 'Greet the driver as you get on the bus.', NULL),
  ('tr-04', 'level-1', 'Thank the driver as you get off the bus.', NULL),
  ('tr-05', 'level-1', 'Ask someone near you on the bus what the next stop is.', NULL),
  ('tr-06', 'level-1', 'Ask someone on the platform if this train stops where you’re going.', NULL),
  ('tr-07', 'level-1', 'Ask someone on the platform how long the wait usually is.', NULL),
  ('tr-08', 'level-1', 'Say something about the delay to someone waiting near you.', NULL),
  ('tr-09', 'level-1', 'Ask someone at the station which exit is best for where you’re going.', NULL),
  ('tr-10', 'level-1', 'Ask someone at the ticket machine which fare they’d recommend.', NULL),
  ('tr-11', 'level-1', 'Ask someone in the subway station how to get to another line.', NULL),
  ('tr-12', 'level-1', 'Offer your seat to someone who’s standing.', NULL),
  ('tr-13', 'level-1', 'Ask someone reading on the train if they’d recommend the book.', NULL),
  ('tr-14', 'level-1', 'Ask someone with a suitcase if they’re heading somewhere fun.', NULL),
  ('tr-15', 'level-1', 'Ask someone with a bike on the train where they like to ride.', NULL),
  ('tr-16', 'level-1', 'Say hi to someone you often see on your commute.', NULL);
--> statement-breakpoint
INSERT INTO justgo.venue_cards (id, venue_id, position, challenge_id) VALUES
  ('TR-01', 'transit', 1, 'tr-01'),
  ('TR-02', 'transit', 2, 'tr-02'),
  ('TR-03', 'transit', 3, 'tr-03'),
  ('TR-04', 'transit', 4, 'tr-04'),
  ('TR-05', 'transit', 5, 'tr-05'),
  ('TR-06', 'transit', 6, 'tr-06'),
  ('TR-07', 'transit', 7, 'tr-07'),
  ('TR-08', 'transit', 8, 'tr-08'),
  ('TR-09', 'transit', 9, 'tr-09'),
  ('TR-10', 'transit', 10, 'tr-10'),
  ('TR-11', 'transit', 11, 'tr-11'),
  ('TR-12', 'transit', 12, 'tr-12'),
  ('TR-13', 'transit', 13, 'tr-13'),
  ('TR-14', 'transit', 14, 'tr-14'),
  ('TR-15', 'transit', 15, 'tr-15'),
  ('TR-16', 'transit', 16, 'tr-16');
