INSERT INTO photo_storage_objects (object_key,owner_id,catch_id,byte_size,state,inventory_seen,created_at)
VALUES {{rows}} ON CONFLICT(object_key) DO UPDATE SET byte_size=excluded.byte_size,inventory_seen=1
WHERE photo_storage_objects.state='stored' AND (SELECT initialized FROM photo_storage_settings WHERE id=1)=0
