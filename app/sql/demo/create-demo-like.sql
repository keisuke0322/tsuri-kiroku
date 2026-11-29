INSERT INTO catch_likes(catch_id,user_id) SELECT id,? FROM catches WHERE created_at=? AND owner_id=? AND NOT EXISTS(SELECT 1 FROM data_migrations WHERE name=?) ON CONFLICT DO NOTHING
