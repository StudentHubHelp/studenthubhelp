export function buildPropertySeoTitle(propertyName, category, city, maxLength = 60, area = '') {
  const name = String(propertyName ?? 'Property Details').replace(/\s+/g, ' ').trim() || 'Property Details';
  const categoryName = String(category ?? 'Student service').replace(/\s+/g, ' ').trim() || 'Student service';
  const brand = 'StudentHubHelp';
  const cityName = String(city ?? '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/\b[a-z]/g, char => char.toUpperCase());
  const areaName = String(area ?? '').replace(/\s+/g, ' ').trim();
  const clip = (value, max) => value.length <= max ? value : value.slice(0, Math.max(1, max - 1)).trimEnd() + '…';

  const nameReserve = Math.min(name.length, 11);
  const compactCity = cityName.length > 14 ? clip(cityName, 14) : cityName;
  const fixedSuffix = categoryName + (compactCity ? ' in ' + compactCity : '') + ' | ' + brand;
  const fixedTitleLength = nameReserve + 3 + fixedSuffix.length;
  const areaBudget = areaName && compactCity ? maxLength - fixedTitleLength - 2 : 0;
  const compactArea = areaBudget >= 4 ? clip(areaName, areaBudget) : '';
  const suffix = categoryName + (compactCity ? ' in ' + (compactArea ? compactArea + ', ' : '') + compactCity : '') + ' | ' + brand;
  const nameBudget = Math.max(1, maxLength - suffix.length - 3);
  let titleName = name;
  const nameWords = name.split(/\s+/).filter(Boolean);
  const codeToken = nameWords.find(word => /^[A-Z]{1,3}\d{1,3}$/i.test(word));
  if (codeToken && nameBudget >= codeToken.length + 4) {
    const firstBudget = Math.max(1, nameBudget - codeToken.length - 1);
    titleName = nameWords[0].slice(0, firstBudget).trimEnd() + '…' + codeToken;
  }
  if (titleName.length > nameBudget) {
    if (nameBudget === 1) titleName = titleName.slice(0, 1);
    else {
      const raw = titleName.slice(0, nameBudget - 1);
      const trimmedRaw = raw.trimEnd();
      const shortened = /\s$/.test(raw) || /\s/.test(titleName[raw.length] || '') ? trimmedRaw : (trimmedRaw.replace(/\s+\S*$/, '').trim() || trimmedRaw);
      titleName = shortened + '…';
    }
  }
  return titleName + ' | ' + suffix;
}
