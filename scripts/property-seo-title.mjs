export function buildPropertySeoTitle(propertyName, category, city, maxLength = 60, area = '') {
  const name = String(propertyName ?? 'Property Details').replace(/\\s+/g, ' ').trim() || 'Property Details';
  const categoryName = String(category ?? 'Student service').replace(/\\s+/g, ' ').trim() || 'Student service';
  const brand = 'StudentHubHelp';
  const cityName = String(city ?? '').replace(/\\s+/g, ' ').trim();
  const areaName = String(area ?? '').replace(/\\s+/g, ' ').trim();
  const location = [areaName, cityName].filter(Boolean).join(', ');
  const suffixBase = categoryName + (location ? ' in ' + location : '') + ' | ' + brand;
  const suffixBudget = Math.max(12, maxLength - 4);
  let suffix = suffixBase;
  if (suffix.length > suffixBudget) {
    const fixed = categoryName.length + 4 + brand.length + 3;
    const placeBudget = Math.max(5, suffixBudget - fixed);
    let place = location;
    if (areaName && cityName) {
      const cityBudget = Math.min(cityName.length, Math.max(5, Math.floor((placeBudget - 2) * 0.45)));
      const areaBudget = Math.max(2, placeBudget - cityBudget - 2);
      const clip = (value, max) => value.length <= max ? value : value.slice(0, Math.max(1, max - 1)).trimEnd() + '…';
      place = clip(areaName, areaBudget) + ', ' + clip(cityName, cityBudget);
    } else if (place.length > placeBudget) {
      place = place.slice(0, Math.max(1, placeBudget - 1)).trimEnd() + '…';
    }
    suffix = categoryName + (place ? ' in ' + place : '') + ' | ' + brand;
  }
  const nameBudget = Math.max(1, maxLength - suffix.length - 3);
  let titleName = name;
  if (titleName.length > nameBudget) {
    if (nameBudget === 1) titleName = titleName.slice(0, 1);
    else {
      const raw = titleName.slice(0, nameBudget - 1);
      const shortened = raw.replace(/\\s+\\S*$/, '').trim() || raw.trim();
      titleName = shortened + '…';
    }
  }
  return titleName + ' | ' + suffix;
}
