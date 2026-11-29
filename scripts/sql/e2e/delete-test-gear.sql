DELETE FROM gear WHERE owner_id='{{userId}}' AND (memo='{{marker}}' OR name LIKE '{{marker}}-%')
