DELETE FROM auth_sessions WHERE expires_at<=? OR token_hash=?
