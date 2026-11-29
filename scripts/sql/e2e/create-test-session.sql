INSERT INTO auth_sessions (token_hash,user_id,expires_at)
SELECT '{{hash}}', user_id, {{expires}} FROM profiles WHERE user_id='{{userId}}'
