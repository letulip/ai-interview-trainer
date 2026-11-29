// Особенности браузера, о которых стоит предупредить владельца.

/**
 * Safari и любой браузер на iPhone и iPad (все они на WebKit) удаляют данные сайта, который не открывали 7 дней,
 * – кроме приложения, добавленного на экран «Домой». Возвращает true, если риск есть: WebKit и не установлено.
 */
export function sevenDayCapRisk(userAgent: string, standalone: boolean): boolean {
  if (standalone) return false;
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && /Mobile\//.test(userAgent));
  const macSafari = /Macintosh/.test(userAgent) && /Safari\//.test(userAgent) && !/Chrome\/|Chromium\/|Edg\/|OPR\/|Firefox\//.test(userAgent);
  return ios || macSafari;
}

/** Открыто как установленное приложение (экран «Домой», окно PWA). */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches);
}

export function storageCapRisk(): boolean {
  return typeof navigator !== 'undefined' && sevenDayCapRisk(navigator.userAgent, isStandalone());
}
