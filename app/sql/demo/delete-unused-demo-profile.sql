DELETE FROM profiles WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM catches WHERE owner_id=?) AND NOT EXISTS(SELECT 1 FROM catch_likes WHERE user_id=?)
