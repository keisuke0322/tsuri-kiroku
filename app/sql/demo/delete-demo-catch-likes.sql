DELETE FROM catch_likes WHERE catch_id IN (SELECT id FROM catches WHERE owner_id IN ({{owners}}))
