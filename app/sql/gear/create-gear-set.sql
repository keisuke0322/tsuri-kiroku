INSERT INTO gear_sets (owner_id,name,target_species,method,gear_json,favorite,retired) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM gear_sets WHERE owner_id=?)<?
