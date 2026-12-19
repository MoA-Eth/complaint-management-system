import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';

/**
 * The staff workspace is in English until it is translated. A visitor's Amharic choice is kept
 * for the public pages (PublicLayout restores it); nothing is drawn until English is active, so
 * staff never see a half-translated screen.
 */
export function StaffLanguage() {
  const { i18n } = useTranslation();
  useEffect(() => {
    if (i18n.language !== 'en') void i18n.changeLanguage('en');
  });
  return i18n.language === 'en' ? <Outlet /> : null;
}
