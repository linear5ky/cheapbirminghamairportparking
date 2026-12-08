-- Sender address for outbound mail, separate from smtpuser.
-- Mailjet's SMTP username is an API key, which cannot be used as the From address.
-- Safe to run more than once. The API also adds this column on startup.

SET @add_fromemail := (
  SELECT IF(COUNT(*) = 0, 'ALTER TABLE `tbl_settings` ADD COLUMN `fromemail` varchar(100) DEFAULT NULL AFTER `bccemail`', 'DO 0')
  FROM information_schema.COLUMNS
  WHERE table_schema = DATABASE() AND table_name = 'tbl_settings' AND column_name = 'fromemail'
);
PREPARE add_fromemail FROM @add_fromemail;
EXECUTE add_fromemail;
DEALLOCATE PREPARE add_fromemail;
