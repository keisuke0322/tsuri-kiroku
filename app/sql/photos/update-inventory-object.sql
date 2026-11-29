UPDATE photo_storage_objects SET byte_size=?,inventory_seen=1 WHERE object_key=? AND state='stored' AND inventory_seen=0 AND (SELECT initialized FROM photo_storage_settings WHERE id=1)=0
