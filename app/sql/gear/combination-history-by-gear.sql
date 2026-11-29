AND EXISTS (SELECT 1 FROM json_each(cc.gear_json) g WHERE json_extract(g.value,'$.id')=?)
