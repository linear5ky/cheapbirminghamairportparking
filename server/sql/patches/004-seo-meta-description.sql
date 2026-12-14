-- Meta description for public SEO (admin Domains > Meta description).
-- If this errors with "Duplicate column", the column already exists (or restart the API so ensureSchema runs).
ALTER TABLE `tbl_websites`
  ADD COLUMN `meta_description` varchar(320) DEFAULT NULL;

-- Birmingham site (id=1): fix brand spelling and seed on-page copy when still on defaults.
-- Safe to re-run: only updates rows that still match the old misspelling / empty fields.

UPDATE `tbl_websites`
SET
  `web_name` = 'Cheap Birmingham Airport Parking',
  `airport_name` = COALESCE(NULLIF(TRIM(`airport_name`), ''), 'Birmingham Airport (BHX)'),
  `title` = COALESCE(NULLIF(TRIM(`title`), ''), 'Cheap Birmingham Airport Parking | BHX Park & Ride'),
  `meta_description` = COALESCE(
    NULLIF(TRIM(`meta_description`), ''),
    'Compare Birmingham Airport (BHX) park and ride and meet & greet parking. Live prices, secure booking, and UK customer support.'
  ),
  `introduction` = COALESCE(
    NULLIF(TRIM(`introduction`), ''),
    '<p>We compare trusted car parks serving <strong>Birmingham Airport (BHX)</strong> so you can see live prices for your travel dates and book in minutes. Choose park and ride or meet and greet options from vetted, insured operators.</p>'
  ),
  `why_choose` = COALESCE(
    NULLIF(TRIM(`why_choose`), ''),
    '<ul><li>Live prices for your exact travel dates</li><li>Park and ride and meet &amp; greet options</li><li>Secure checkout with Stripe</li><li>UK-based customer support</li></ul>'
  )
WHERE `id` = 1
  AND (
    `web_name` LIKE '%Aiport%'
    OR TRIM(COALESCE(`title`, '')) = ''
    OR TRIM(COALESCE(`meta_description`, '')) = ''
    OR TRIM(COALESCE(`introduction`, '')) = ''
    OR TRIM(COALESCE(`why_choose`, '')) = ''
  );