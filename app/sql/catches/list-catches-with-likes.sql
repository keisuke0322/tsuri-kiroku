SELECT c.*,p.display_name AS authorName,
(SELECT COUNT(*) FROM catch_likes l WHERE l.catch_id=c.id) AS likeCount,
EXISTS(SELECT 1 FROM catch_likes l WHERE l.catch_id=c.id AND l.user_id=?) AS liked
FROM catches c JOIN profiles p ON p.user_id=c.owner_id ORDER BY c.date DESC,c.id DESC
