INSERT INTO profiles(user_id,display_name,bio) SELECT ?,?,? WHERE NOT EXISTS(SELECT 1 FROM data_migrations WHERE name=?) ON CONFLICT(user_id) DO NOTHING
