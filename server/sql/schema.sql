-- Database schema for the booking system (fresh install).
--
-- The app reads and writes the same tbl_* tables as the legacy PHP booking app, so this is that
-- schema, adjusted for MySQL 8+ / MariaDB 10.5+: utf8mb4 throughout, NULL instead of zero dates,
-- InnoDB only, and no AUTO_INCREMENT counters carried over. It only creates missing tables and
-- never drops anything, so running it against an existing database is harmless.
--
-- The API creates its own three extra tables on first start (tbl_audit_logs,
-- tbl_api_refresh_tokens, tbl_invoices). Moving an existing legacy database instead? See
-- sql/HOWTO.txt and sql/patches/.
--
-- Usage: mysql -u <user> -p <database> < server/sql/schema.sql

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `api_log` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `supplier_name` varchar(200) NOT NULL,
  `reference_id` varchar(200) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `park_via_api` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `api_key` varchar(255) DEFAULT NULL,
  `subscription_key` varchar(255) DEFAULT NULL,
  `operator_id` int(11) DEFAULT NULL,
  `product_code` varchar(255) DEFAULT NULL,
  `airport` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_agents` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `agent` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_booking` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `price` decimal(11,2) DEFAULT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `carReg` varchar(25) DEFAULT NULL,
  `carMake` varchar(25) DEFAULT NULL,
  `carModel` varchar(25) DEFAULT NULL,
  `carColour` varchar(25) DEFAULT NULL,
  `OutTerminal` varchar(25) DEFAULT NULL,
  `RetTerminal` varchar(25) DEFAULT NULL,
  `OutFltNo` varchar(25) DEFAULT NULL,
  `InFltNo` varchar(25) DEFAULT NULL,
  `firstName` varchar(100) DEFAULT NULL,
  `surname` varchar(100) DEFAULT NULL,
  `email` varchar(100) DEFAULT NULL,
  `contactNumber` varchar(50) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `booked_at` datetime DEFAULT NULL,
  `depart_at` datetime DEFAULT NULL,
  `return_at` datetime DEFAULT NULL,
  `passenger` int(11) DEFAULT NULL,
  `show_status` int(1) NOT NULL DEFAULT '1',
  `status` int(1) NOT NULL DEFAULT '1',
  `source` varchar(100) DEFAULT NULL,
  `operator_id` int(11) DEFAULT NULL,
  `agent_id` int(11) DEFAULT NULL,
  `airport` varchar(25) DEFAULT NULL,
  `product_id` int(11) DEFAULT NULL,
  `payment_id` varchar(255) DEFAULT NULL,
  `receipt_number` varchar(25) DEFAULT NULL,
  `cancellation_fee` decimal(11,2) DEFAULT NULL,
  `refund_amount` decimal(11,2) DEFAULT NULL,
  `reverse_transfer` bit(1) NOT NULL DEFAULT b'0',
  `reason` text,
  `promocode` varchar(255) NOT NULL,
  `promo_price` varchar(255) NOT NULL,
  `booking_type` enum('Arrival','Online') DEFAULT 'Arrival',
  `transaction_id` varchar(200) NOT NULL,
  `third_party_rec` int(11) NOT NULL DEFAULT '0',
  `note_desc` longtext,
  `google_cost` decimal(11,2) DEFAULT '0.00',
  `is_paid` tinyint(2) DEFAULT NULL,
  `hubspot` tinyint(1) NOT NULL DEFAULT '0',
  `hubspot_id` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `price_2` (`price`),
  KEY `idx_reference` (`reference`),
  KEY `idx_carReg` (`carReg`),
  KEY `idx_email` (`email`),
  KEY `idx_created_at` (`created_at`),
  KEY `idx_booked_at` (`booked_at`),
  KEY `idx_depart_at` (`depart_at`),
  KEY `idx_return_at` (`return_at`),
  KEY `idx_status` (`status`),
  KEY `idx_operator_id` (`operator_id`),
  KEY `idx_agent_id` (`agent_id`),
  KEY `idx_airport` (`airport`),
  KEY `idx_product_id` (`product_id`),
  KEY `idx_payment_id` (`payment_id`),
  KEY `idx_receipt_number` (`receipt_number`),
  KEY `idx_transaction_id` (`transaction_id`),
  KEY `idx_is_paid` (`is_paid`),
  KEY `idx_carMake` (`carMake`),
  KEY `idx_carModel` (`carModel`),
  KEY `idx_carColour` (`carColour`),
  KEY `idx_OutTerminal` (`OutTerminal`),
  KEY `idx_RetTerminal` (`RetTerminal`),
  KEY `idx_OutFltNo` (`OutFltNo`),
  KEY `idx_InFltNo` (`InFltNo`),
  KEY `idx_firstName` (`firstName`),
  KEY `idx_surname` (`surname`),
  KEY `idx_contactNumber` (`contactNumber`),
  KEY `idx_passenger` (`passenger`),
  KEY `idx_show_status` (`show_status`),
  KEY `idx_cancellation_fee` (`cancellation_fee`),
  KEY `idx_refund_amount` (`refund_amount`),
  KEY `idx_reverse_transfer` (`reverse_transfer`),
  KEY `idx_promocode` (`promocode`),
  KEY `idx_promo_price` (`promo_price`),
  KEY `idx_booking_type` (`booking_type`),
  KEY `idx_third_party_rec` (`third_party_rec`),
  KEY `idx_google_cost` (`google_cost`),
  KEY `idx_hubspot` (`hubspot`),
  KEY `idx_hubspot_id` (`hubspot_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_booking_account` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `airport` varchar(50) NOT NULL,
  `date_from` date NOT NULL,
  `date_to` date NOT NULL,
  `qty` int(11) NOT NULL,
  `amount` double(10,2) NOT NULL,
  `google_cost` double(10,2) NOT NULL,
  `gcost_image` longtext NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_booking_addons` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `booking_id` int(11) NOT NULL,
  `addon_id` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_booking_collect` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `booking_id` int(11) NOT NULL,
  `driver_id` int(11) NOT NULL,
  `late_charges` double NOT NULL DEFAULT '0',
  `description` longtext,
  `status` enum('collected','returned') NOT NULL DEFAULT 'collected',
  `is_send_mail` tinyint(4) DEFAULT NULL,
  `date_added` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_booking_id` (`booking_id`),
  KEY `idx_driver_id` (`driver_id`),
  KEY `idx_late_charges` (`late_charges`),
  KEY `idx_status` (`status`),
  KEY `idx_date_added` (`date_added`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_booking_prices` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `booking_id` int(11) NOT NULL,
  `booking_price` decimal(10,2) NOT NULL,
  `orignal_price` double(10,2) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_booking_reviews` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `website_code` int(11) NOT NULL,
  `reference` varchar(100) NOT NULL,
  `rating` int(11) NOT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` tinyint(2) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_close_outs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `product_id` int(11) NOT NULL,
  `close_out_type_id` int(11) NOT NULL,
  `close_out_from` date DEFAULT NULL,
  `close_out_to` date DEFAULT NULL,
  PRIMARY KEY (`id`,`product_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_drivers` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `airport` varchar(30) NOT NULL,
  `name` varchar(100) NOT NULL,
  `phone` varchar(20) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_operators` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `description` varchar(255) DEFAULT NULL,
  `parked` varchar(10) DEFAULT '0',
  `capacity` varchar(25) DEFAULT NULL,
  `status` enum('active','inactive') DEFAULT 'active',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `changed_at` datetime DEFAULT NULL,
  `get_limiter_time` varchar(255) NOT NULL DEFAULT '00:00',
  PRIMARY KEY (`id`),
  KEY `description` (`description`,`parked`,`capacity`,`status`,`created_at`,`changed_at`),
  KEY `description_2` (`description`),
  KEY `capacity` (`capacity`),
  KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_product_addons` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `product_id` int(11) NOT NULL,
  `addon_name` varchar(100) NOT NULL,
  `addon_price` double(10,2) NOT NULL,
  `addon_desc` text,
  `addon_status` tinyint(4) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_product_band` (
  `master_id` int(11) NOT NULL DEFAULT '0',
  `name` int(11) NOT NULL DEFAULT '0',
  `daily_rate` decimal(11,2) DEFAULT '0.00',
  `day_rate` decimal(11,2) DEFAULT '0.00',
  PRIMARY KEY (`master_id`,`name`),
  KEY `product_id` (`master_id`,`name`,`daily_rate`,`day_rate`),
  KEY `product_id_2` (`master_id`),
  KEY `name` (`name`),
  KEY `day_rate` (`day_rate`),
  KEY `daily_rate` (`daily_rate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_product_band_master` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `product_id` int(11) NOT NULL,
  `name` varchar(255) DEFAULT NULL,
  `daily_rate` decimal(11,2) NOT NULL,
  `day_rate` decimal(11,2) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `id` (`id`),
  KEY `product_id` (`product_id`),
  KEY `name` (`name`),
  KEY `daily_rate` (`daily_rate`),
  KEY `day_rate` (`day_rate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_product_email_config` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `product_id` int(11) NOT NULL,
  `useful_information` text NOT NULL,
  `parking_facility_contact` text NOT NULL,
  `what_to_do_when_you_arrive` text NOT NULL,
  `what_to_do_when_you_return` text NOT NULL,
  `security_information` int(11) NOT NULL,
  `date_created` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_products` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `product_code` varchar(25) DEFAULT NULL,
  `name` varchar(100) DEFAULT NULL,
  `telephone` varchar(25) DEFAULT NULL,
  `address` text,
  `postcode` varchar(25) DEFAULT NULL,
  `parent` varchar(25) DEFAULT NULL,
  `airport` varchar(30) DEFAULT NULL,
  `latitude` varchar(25) DEFAULT NULL,
  `longitude` varchar(25) DEFAULT NULL,
  `logo` varchar(255) DEFAULT NULL,
  `distance_miles` varchar(25) DEFAULT NULL,
  `transfer_time` varchar(25) DEFAULT NULL,
  `is_none_amendable` bit(1) DEFAULT b'0',
  `meet_and_greet` bit(1) DEFAULT b'0',
  `on_airport` bit(1) DEFAULT b'0',
  `park_mark` bit(1) DEFAULT b'0',
  `product_type` varchar(30) DEFAULT NULL,
  `notice_period` varchar(25) DEFAULT NULL,
  `opening_time` varchar(25) DEFAULT NULL,
  `closing_time` varchar(25) DEFAULT NULL,
  `commission` varchar(25) DEFAULT NULL,
  `linked_product_code` varchar(25) DEFAULT NULL,
  `linked_price` decimal(10,2) DEFAULT NULL,
  `directions` text,
  `introduction` text,
  `information` text,
  `security_measures` text,
  `arrival_procedures` text,
  `departure_procedures` text,
  `disabled_facilities` text,
  `transfers` text,
  `score_price` decimal(10,2) DEFAULT NULL,
  `score_accessibility` decimal(10,2) DEFAULT NULL,
  `score_efficiency` decimal(10,2) DEFAULT NULL,
  `score_security` decimal(10,2) DEFAULT NULL,
  `capacity` int(11) NOT NULL DEFAULT '0',
  `adjust_prices_by_capacity` int(11) NOT NULL DEFAULT '0',
  `capacity_threshold_one` int(11) NOT NULL DEFAULT '0',
  `capacity_threshold_one_increase` int(11) NOT NULL DEFAULT '0',
  `capacity_threshold_two` int(11) NOT NULL DEFAULT '0',
  `capacity_threshold_two_increase` int(11) NOT NULL DEFAULT '0',
  `created_at` datetime DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  `deleted_at` datetime DEFAULT NULL,
  `operator_id` int(11) DEFAULT NULL,
  `exclusive_to_website_id` int(11) DEFAULT NULL,
  `useful_information` text CHARACTER SET utf8mb4,
  `driver_contact` varchar(30) DEFAULT NULL,
  `parking_facility_contact` text CHARACTER SET utf8mb4,
  `what_to_do_when_you_arrive` text CHARACTER SET utf8mb4,
  `what_to_do_when_you_return` text CHARACTER SET utf8mb4,
  `security_information` text CHARACTER SET utf8mb4,
  `get_limiter_time` varchar(255) NOT NULL DEFAULT '00:00',
  `operator_id_show` int(11) NOT NULL DEFAULT '1',
  PRIMARY KEY (`id`),
  UNIQUE KEY `product_code` (`product_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_promotion_code` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `code` varchar(100) DEFAULT NULL,
  `promotional_name` varchar(200) DEFAULT NULL,
  `amount` int(100) DEFAULT NULL,
  `valid_from` date DEFAULT NULL,
  `valid_to` date DEFAULT NULL,
  `agent` varchar(100) NOT NULL,
  `agent_id` int(11) NOT NULL,
  `website` varchar(150) NOT NULL,
  `type` varchar(200) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_ranges` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `product_id` int(11) NOT NULL,
  `dfrom` date DEFAULT NULL,
  `dto` date DEFAULT NULL,
  `monday` int(11) DEFAULT NULL,
  `tuesday` int(11) DEFAULT NULL,
  `wednesday` int(11) DEFAULT NULL,
  `thursday` int(11) DEFAULT NULL,
  `friday` int(11) DEFAULT NULL,
  `saturday` int(11) DEFAULT NULL,
  `sunday` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='tbl_ranges';

CREATE TABLE IF NOT EXISTS `tbl_reference` (
  `reference` int(11) NOT NULL DEFAULT '1000'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_roles` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `description` varchar(120) DEFAULT NULL,
  `permissions` text,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `smtphost` varchar(100) NOT NULL,
  `smtpuser` varchar(50) NOT NULL,
  `smtppass` varchar(100) NOT NULL,
  `smtpport` int(20) NOT NULL,
  `bccemail` varchar(50) DEFAULT NULL,
  `fromemail` varchar(100) DEFAULT NULL,
  `capacity_limit` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_supplier` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `access_token` longtext NOT NULL,
  `status` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `code` varchar(200) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `first_name` varchar(120) DEFAULT NULL,
  `last_name` varchar(120) DEFAULT NULL,
  `email` varchar(120) NOT NULL,
  `phone` varchar(120) DEFAULT NULL,
  `password` varchar(255) DEFAULT NULL,
  `role_id` int(11) NOT NULL DEFAULT '0',
  `status` enum('active','inactive','pending') NOT NULL DEFAULT 'inactive',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `type` enum('Staff','Cleint') DEFAULT 'Staff',
  `pic` text,
  `airport` varchar(25) DEFAULT NULL,
  `operator_id` varchar(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tbl_websites` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `short_code` varchar(25) NOT NULL,
  `web_name` varchar(100) NOT NULL,
  `airport_name` varchar(100) DEFAULT NULL,
  `domain` varchar(100) NOT NULL,
  `legal_name` varchar(100) NOT NULL,
  `email` varchar(100) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `type` enum('AIRPORT','PORT') DEFAULT 'AIRPORT',
  `code` varchar(10) DEFAULT NULL,
  `title` varchar(255) DEFAULT NULL,
  `meta_description` varchar(320) DEFAULT NULL,
  `logo` varchar(255) DEFAULT NULL,
  `reviews` varchar(255) DEFAULT NULL,
  `introduction` text,
  `customer_service` varchar(25) DEFAULT NULL,
  `footer` varchar(255) DEFAULT NULL,
  `terms_conditions` text,
  `privacy_policy` text,
  `contact_us` text,
  `why_choose` text,
  `header_color` varchar(255) NOT NULL,
  `footer_color` varchar(255) NOT NULL,
  `google_analytics_id` varchar(255) DEFAULT NULL,
  `google_adwords_id` varchar(255) DEFAULT NULL,
  `google_conversion_event_id` varchar(255) DEFAULT NULL,
  `secret_key` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `publisher_key` varchar(255) NOT NULL,
  `cur` varchar(100) NOT NULL,
  `payment_redirection` varchar(255) NOT NULL,
  `payment_method_redirection` varchar(255) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Roles are matched by description (see roleSlugFromDescription). Ids 1-3 match the legacy app.
INSERT IGNORE INTO `tbl_roles` (`id`, `description`) VALUES
  (1, 'Superadmin'),
  (2, 'Admin'),
  (3, 'Affiliate/Agent'),
  (4, 'Operator'),
  (5, 'Driver'),
  (6, 'Supplier');
