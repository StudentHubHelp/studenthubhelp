export function buildPropertySeoTitle(propertyName, category, city, maxLength = 60, area = '') {
  const name = String(propertyName ?? 'Property Details').replace(/\s+/g, ' ').trim() || 'Property Details';
  const categoryName = String(category ?? 'Student service').replace(/\s+/g, ' ').trim() || 'Student service';
  const brand = 'StudentHubHelp';
  const cityName = String(city ?? '').replace(/\s+/g, ' ').trim();
  const areaName = String(area ?? '').replace(/\s+/g, ' ').trim();
  const clip = (value, max) => value.length <= max ? value : value.slice(0, Math.max(1, max - 1)).trimEnd() + '…';

  const nameReserve = Math.min(name.length, 12);
  const fixedSuffix = categoryName + (cityName ? ' in ' + cityName : '') + ' | ' + brand;
  const fixedTitleLength = nameReserve + 3 + fixedSuffix.length;
  const areaBudget = areaName && cityName ? maxLength - fixedTitleLength - 2 : 0;
  const compactArea = areaBudget >= 4 ? clip(areaName, areaBudget) : '';
  const suffix = categoryName + (cityName ? ' in ' + (compactArea ? compactArea + ', ' : '') + cityName : '') + ' | ' + brand;
  const nameBudget = Math.max(1, maxLength - suffix.length - 3);
  let titleName = name;
  if (titleName.length > nameBudget) {
    if (nameBudget === 1) titleName = titleName.slice(0, 1);
    else {
      const raw = titleName.slice(0, nameBudget - 1);
      const trimmedRaw = raw.trimEnd();
      const shortened = /\s$/.test(raw) ? trimmedRaw : (trimmedRaw.replace(/\s+\S*$/, '').trim() || trimmedRaw);
      titleName = shortened + '…';
    }
  }
  return titleName + ' | ' + suffix;
}
