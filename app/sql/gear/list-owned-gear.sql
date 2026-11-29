SELECT id,kind,name,manufacturer,model,spec,memo,favorite,retired FROM gear WHERE owner_id=? ORDER BY favorite DESC,name,id
