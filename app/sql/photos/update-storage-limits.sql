UPDATE photo_storage_settings SET global_limit_bytes=?,user_limit_bytes=? WHERE id=1 AND (global_limit_bytes!=? OR user_limit_bytes!=?)
