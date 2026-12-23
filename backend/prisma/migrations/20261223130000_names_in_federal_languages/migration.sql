-- Category and work unit names in Afaan Oromo, Tigrinya, Somali and Afar (public pages).
ALTER TABLE "category" ADD COLUMN "name_i18n" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "work_unit" ADD COLUMN "name_i18n" JSONB NOT NULL DEFAULT '{}';
