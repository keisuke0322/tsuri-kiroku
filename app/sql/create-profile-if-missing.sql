INSERT INTO profiles (user_id,display_name,bio) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING
