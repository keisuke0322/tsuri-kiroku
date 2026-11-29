INSERT INTO gear (owner_id,kind,name,manufacturer,model,spec,memo,favorite,retired) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM gear WHERE owner_id=?)<?
