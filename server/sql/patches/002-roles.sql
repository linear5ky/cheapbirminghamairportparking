-- Roles for a database moved over from the legacy app. Safe to run more than once.
--
-- 1. The legacy app only has Superadmin, Admin and Affiliate/Agent roles. The API finds roles by
--    description and, when a role is missing, falls back to role id 2 (Admin): without these rows,
--    creating an operator, driver or supplier login would silently give it full admin access.
-- 2. Legacy per-operator "Admin" logins become Operators (see below).

INSERT INTO `tbl_roles` (`description`)
SELECT 'Operator' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `tbl_roles` WHERE LOWER(`description`) LIKE '%operator%');
INSERT INTO `tbl_roles` (`description`)
SELECT 'Driver' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `tbl_roles` WHERE LOWER(`description`) LIKE '%driver%');
INSERT INTO `tbl_roles` (`description`)
SELECT 'Supplier' FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `tbl_roles` WHERE LOWER(`description`) LIKE '%supplier%');

-- The legacy app had no operator role: its per-operator logins were "Admin" users with an operator
-- or airport set, which the legacy app used to limit what they saw. Here the Admin role reaches
-- every website, user and setting, so those logins become Operators, which stay limited to the
-- operator and airport on the user. Superadmin logins are not changed.
UPDATE `tbl_users`
SET `role_id` = (SELECT `id` FROM `tbl_roles` WHERE `description` = 'Operator' ORDER BY `id` LIMIT 1)
WHERE `role_id` IN (SELECT `id` FROM `tbl_roles` WHERE LOWER(TRIM(`description`)) = 'admin')
  AND (TRIM(COALESCE(`operator_id`, '')) NOT IN ('', '*', '0')
       OR TRIM(COALESCE(`airport`, '')) NOT IN ('', '*'));
