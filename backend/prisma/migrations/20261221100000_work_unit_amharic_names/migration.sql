-- Amharic names for the placeholder work units, so the Amharic complaint form is not in English.
-- Only fills names that are still empty: anything an administrator has entered is kept.
UPDATE "work_unit" AS w SET "name_am" = v.name_am, "updated_at" = now()
FROM (VALUES
  ('MINISTER_OFFICE',     'የሚኒስትሩ ጽሕፈት ቤት'),
  ('HUMAN_RESOURCES',     'የሰው ሀብት አስተዳደር'),
  ('FINANCE_PROCUREMENT', 'ፋይናንስና ግዥ'),
  ('PROPERTY_ADMIN',      'የንብረት አስተዳደር'),
  ('AGRI_EXTENSION',      'የግብርና ኤክስቴንሽን'),
  ('REGIONAL_OFFICE',     'የክልል ወይም የቅርንጫፍ ጽሕፈት ቤት'),
  ('NOT_SURE',            'እርግጠኛ አይደለሁም / ሌላ'),
  ('NOT_RECORDED',        'አልተመዘገበም (ከጥቆማ ቅጹ በፊት የቀረቡ)')
) AS v(code, name_am)
WHERE w."code" = v.code AND (w."name_am" IS NULL OR w."name_am" = '');
