UPDATE photo_storage_objects SET inventory_seen=0 WHERE state='stored'; UPDATE photo_storage_settings SET maintenance=0,initialized=0,inventory_cursor=NULL WHERE id=1;
