-- name: combination-history-by-gear
AND EXISTS (SELECT 1 FROM json_each(cc.gear_json) g WHERE json_extract(g.value,'$.id')=?)

-- name: combination-history-by-set
AND cc.set_id=?

-- name: combination-history-by-signature
AND cc.signature=(SELECT source.signature FROM catch_combinations source JOIN catches owner ON owner.id=source.catch_id WHERE source.id=? AND owner.owner_id=?)

-- name: combination-history-by-species
AND EXISTS (SELECT 1 FROM json_each(cc.species_json) s WHERE s.value=?)

-- name: combination-values
(?,?,?,?,?,?,?,?)

-- name: create-gear
INSERT INTO gear (owner_id,kind,name,manufacturer,model,spec,memo,favorite,retired) SELECT ?,?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM gear WHERE owner_id=?)<?

-- name: create-gear-set
INSERT INTO gear_sets (owner_id,name,target_species,method,gear_json,favorite,retired) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM gear_sets WHERE owner_id=?)<?

-- name: delete-catch-combinations
DELETE FROM catch_combinations WHERE catch_id=?

-- name: find-owned-gear-ids
SELECT id FROM gear WHERE owner_id=? AND id IN ({{ids}})

-- name: find-owned-set-id
SELECT id FROM gear_sets WHERE id=? AND owner_id=?

-- name: insert-catch-combinations
INSERT INTO catch_combinations (catch_id,set_id,set_name,method,gear_json,species_json,signature,sort_order) VALUES {{rows}}

-- name: list-owned-gear
SELECT id,kind,name,manufacturer,model,spec,memo,favorite,retired FROM gear WHERE owner_id=? ORDER BY favorite DESC,name,id

-- name: list-owned-gear-ids
SELECT id FROM gear WHERE owner_id=?

-- name: list-owned-gear-sets
SELECT id,name,target_species AS targetSpecies,method,gear_json,favorite,retired FROM gear_sets WHERE owner_id=? ORDER BY favorite DESC,name,id

-- name: list-owned-set-ids
SELECT id FROM gear_sets WHERE owner_id=?

-- name: search-combination-history
SELECT cc.*,c.date FROM catch_combinations cc JOIN catches c ON c.id=cc.catch_id WHERE c.owner_id=?
{{filters}}
ORDER BY c.date DESC,c.id DESC,cc.sort_order LIMIT 51 OFFSET ?

-- name: update-gear
UPDATE gear SET kind=?,name=?,manufacturer=?,model=?,spec=?,memo=?,favorite=?,retired=? WHERE id=? AND owner_id=?

-- name: update-gear-set
UPDATE gear_sets SET name=?,target_species=?,method=?,gear_json=?,favorite=?,retired=? WHERE id=? AND owner_id=?
