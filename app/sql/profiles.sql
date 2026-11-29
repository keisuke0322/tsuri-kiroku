-- name: create-profile-if-missing
INSERT INTO profiles (user_id,display_name,bio) VALUES (?,?,?) ON CONFLICT(user_id) DO NOTHING

-- name: find-profile
SELECT user_id AS userId,display_name AS displayName,bio FROM profiles WHERE user_id=?

-- name: update-profile
UPDATE profiles SET display_name=?,bio=? WHERE user_id=?
