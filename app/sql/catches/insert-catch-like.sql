INSERT INTO catch_likes (catch_id,user_id) VALUES (?,?) ON CONFLICT(catch_id,user_id) DO NOTHING
