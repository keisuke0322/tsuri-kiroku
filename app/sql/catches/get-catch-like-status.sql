SELECT COUNT(*) AS likeCount,EXISTS(SELECT 1 FROM catch_likes WHERE catch_id=? AND user_id=?) AS liked FROM catch_likes WHERE catch_id=?
