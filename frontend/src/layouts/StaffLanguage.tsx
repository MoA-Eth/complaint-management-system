import { useEffect, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet } from 'react-router';

/**
 * Wraps every staff route (the workspace and its sign-in pages).
 *
 * The workspace is in English until it is translated. A visitor's Amharic choice is kept for the
 * public pages (PublicLayout restores it); nothing is drawn until English is active, so staff
 * never see a half-translated screen.
 *
 * It also marks <html> with data-area="staff" for the workspace theme in index.css. The mark sits
 * on <html> rather than a wrapper so dialogs and menus, which render at the end of <body>, match.
 */
export function StaffLanguage() {
  const { i18n } = useTranslation();
  useEffect(() => {
    if (i18n.language !== 'en') void i18n.changeLanguage('en');
  });
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.area = 'staff';
    return () => {
      delete root.dataset.area;
    };
  }, []);
  return i18n.language === 'en' ? <Outlet /> : null;
}
