export function buildPropertySeoTitle(propertyName, category, city, maxLength = 60) {
  const name = String(propertyName ?? 'Property Details').replace(/\s+/g, ' ').trim() || 'Property Details';
  const categoryName = String(category ?? 'Student service').replace(/\s+/g, ' ').trim() || 'Student service';
  const brand = 'StudentHubHelp';
  let cityName = String(city ?? '').replace(/\s+/g, ' ').trim();
  const maxSuffixLength = maxLength - 4; // keep at least one property-name character plus " | "
  const suffixLength = () => categoryName.length + (cityName ? 4 + cityName.length : 0) + 3 + brand.length;
  if (suffixLength() > maxSuffixLength && cityName) {
    const maxCityLength = Math.max(1, maxSuffixLength - categoryName.length - 4 - 3 - brand.length);
    if (cityName.length > maxCityLength) {
      cityName = cityName.slice(0, Math.max(1, maxCityLength - 1)).trimEnd() + '…';
    }
  }
  const suffix = categoryName + (cityName ? ' in ' + cityName : '') + ' | ' + brand;
  const nameBudget = Math.max(1, maxLength - suffix.length - 3);
  let titleName = name;
  if (titleName.length > nameBudget) {
    if (nameBudget === 1) {
      titleName = titleName.slice(0, 1);
    } else {
      const raw = titleName.slice(0, nameBudget - 1);
      const shortened = raw.replace(/\s+\S*$/, '').trim() || raw.trim();
      titleName = shortened + '…';
    }
  }
  return titleName + ' | ' + suffix;
}
