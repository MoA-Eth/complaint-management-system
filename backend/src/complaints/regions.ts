/**
 * Ethiopia's regional states and chartered city administrations, as stored in complaint.region.
 * Codes are stable; display names live in the frontend translations.
 */
export const REGION_CODES = [
  'ADDIS_ABABA',
  'AFAR',
  'AMHARA',
  'BENISHANGUL_GUMUZ',
  'CENTRAL_ETHIOPIA',
  'DIRE_DAWA',
  'GAMBELA',
  'HARARI',
  'OROMIA',
  'SIDAMA',
  'SOMALI',
  'SOUTH_ETHIOPIA',
  'SOUTH_WEST_ETHIOPIA',
  'TIGRAY',
] as const;

export type RegionCode = (typeof REGION_CODES)[number];
