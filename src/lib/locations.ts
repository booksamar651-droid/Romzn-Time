export interface LocationEntry {
  id: string;
  country: string;
  state: string;
  district: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

export const LOCATION_DATABASE: LocationEntry[] = [
  // India — West Bengal (Jamia & North Bengal)
  { id: 'in-wb-dar-kharibari', country: 'India', state: 'West Bengal', district: 'Darjeeling', city: 'Kharibari', area: 'Jamia Islamia Area', latitude: 26.5646, longitude: 88.1449, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-dar-batasi', country: 'India', state: 'West Bengal', district: 'Darjeeling', city: 'Kharibari', area: 'Batasi Bazar', latitude: 26.5784, longitude: 88.1651, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-dar-panitanki', country: 'India', state: 'West Bengal', district: 'Darjeeling', city: 'Kharibari', area: 'Panitanki Border', latitude: 26.6472, longitude: 88.1518, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-dar-siliguri', country: 'India', state: 'West Bengal', district: 'Darjeeling', city: 'Siliguri', area: 'Town Centre', latitude: 26.7271, longitude: 88.3953, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-dar-naxalbari', country: 'India', state: 'West Bengal', district: 'Darjeeling', city: 'Naxalbari', area: 'Main Road', latitude: 26.6833, longitude: 88.2001, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-dar-phansidewa', country: 'India', state: 'West Bengal', district: 'Darjeeling', city: 'Phansidewa', area: 'Central Area', latitude: 26.5835, longitude: 88.3665, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-ud-islampur', country: 'India', state: 'West Bengal', district: 'Uttar Dinajpur', city: 'Islampur', area: 'Bus Stand Area', latitude: 26.2614, longitude: 88.1981, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-ud-chopra', country: 'India', state: 'West Bengal', district: 'Uttar Dinajpur', city: 'Chopra', area: 'Chopra Bazar', latitude: 26.3788, longitude: 88.3292, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-ud-raiganj', country: 'India', state: 'West Bengal', district: 'Uttar Dinajpur', city: 'Raiganj', area: 'Central Town', latitude: 25.6185, longitude: 88.1257, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-jal-jalpaiguri', country: 'India', state: 'West Bengal', district: 'Jalpaiguri', city: 'Jalpaiguri', area: 'Town Center', latitude: 26.5435, longitude: 88.7196, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-cb-coochbehar', country: 'India', state: 'West Bengal', district: 'Cooch Behar', city: 'Cooch Behar', area: 'Main Town', latitude: 26.3452, longitude: 89.4482, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-mal-malda', country: 'India', state: 'West Bengal', district: 'Malda', city: 'English Bazar', area: 'Town Hall', latitude: 25.0108, longitude: 88.1411, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-mur-berhampore', country: 'India', state: 'West Bengal', district: 'Murshidabad', city: 'Berhampore', area: 'Central', latitude: 24.1047, longitude: 88.2512, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-kol-parkcircus', country: 'India', state: 'West Bengal', district: 'Kolkata', city: 'Kolkata', area: 'Park Circus', latitude: 22.5431, longitude: 88.3663, timezone: 'Asia/Kolkata' },
  { id: 'in-wb-kol-central', country: 'India', state: 'West Bengal', district: 'Kolkata', city: 'Kolkata', area: 'Central Kolkata', latitude: 22.5726, longitude: 88.3639, timezone: 'Asia/Kolkata' },
  // India — Bihar & Other States
  { id: 'in-br-kis-town', country: 'India', state: 'Bihar', district: 'Kishanganj', city: 'Kishanganj', area: 'Central Bazar', latitude: 26.1032, longitude: 87.9377, timezone: 'Asia/Kolkata' },
  { id: 'in-br-kis-thakurganj', country: 'India', state: 'Bihar', district: 'Kishanganj', city: 'Thakurganj', area: 'Station Road', latitude: 26.4472, longitude: 88.1282, timezone: 'Asia/Kolkata' },
  { id: 'in-br-pur-purnia', country: 'India', state: 'Bihar', district: 'Purnia', city: 'Purnia', area: 'Line Bazar', latitude: 25.7771, longitude: 87.4753, timezone: 'Asia/Kolkata' },
  { id: 'in-br-pat-patna', country: 'India', state: 'Bihar', district: 'Patna', city: 'Patna', area: 'Gandhi Maidan', latitude: 25.5941, longitude: 85.1376, timezone: 'Asia/Kolkata' },
  { id: 'in-as-kam-guwahati', country: 'India', state: 'Assam', district: 'Kamrup Metro', city: 'Guwahati', area: 'Paltan Bazar', latitude: 26.1445, longitude: 91.7362, timezone: 'Asia/Kolkata' },
  { id: 'in-dl-newdelhi', country: 'India', state: 'Delhi', district: 'New Delhi', city: 'New Delhi', area: 'Jama Masjid Area', latitude: 28.6507, longitude: 77.2334, timezone: 'Asia/Kolkata' },
  { id: 'in-mh-mumbai', country: 'India', state: 'Maharashtra', district: 'Mumbai', city: 'Mumbai', area: 'Mohammed Ali Road', latitude: 18.9582, longitude: 72.8321, timezone: 'Asia/Kolkata' },
  { id: 'in-ts-hyderabad', country: 'India', state: 'Telangana', district: 'Hyderabad', city: 'Hyderabad', area: 'Charminar Area', latitude: 17.3616, longitude: 78.4747, timezone: 'Asia/Kolkata' },
  // Bangladesh
  { id: 'bd-dhk-dhaka', country: 'Bangladesh', state: 'Dhaka Division', district: 'Dhaka', city: 'Dhaka', area: 'Motijheel / Central', latitude: 23.8103, longitude: 90.4125, timezone: 'Asia/Dhaka' },
  { id: 'bd-rng-panchagarh', country: 'Bangladesh', state: 'Rangpur Division', district: 'Panchagarh', city: 'Tetulia', area: 'Border Area', latitude: 26.4892, longitude: 88.3474, timezone: 'Asia/Dhaka' },
  { id: 'bd-rng-dinajpur', country: 'Bangladesh', state: 'Rangpur Division', district: 'Dinajpur', city: 'Dinajpur', area: 'Main Town', latitude: 25.6279, longitude: 88.6332, timezone: 'Asia/Dhaka' },
  { id: 'bd-ctg-chattogram', country: 'Bangladesh', state: 'Chattogram Division', district: 'Chattogram', city: 'Chattogram', area: 'Andarkilla', latitude: 22.3569, longitude: 91.7832, timezone: 'Asia/Dhaka' },
  { id: 'bd-syl-sylhet', country: 'Bangladesh', state: 'Sylhet Division', district: 'Sylhet', city: 'Sylhet', area: 'Zindabazar', latitude: 24.8949, longitude: 91.8687, timezone: 'Asia/Dhaka' },
  { id: 'bd-raj-rajshahi', country: 'Bangladesh', state: 'Rajshahi Division', district: 'Rajshahi', city: 'Rajshahi', area: 'Shaheb Bazar', latitude: 24.3745, longitude: 88.6042, timezone: 'Asia/Dhaka' },
  // Pakistan
  { id: 'pk-sd-karachi', country: 'Pakistan', state: 'Sindh', district: 'Karachi', city: 'Karachi', area: 'Saddar', latitude: 24.8607, longitude: 67.0011, timezone: 'Asia/Karachi' },
  { id: 'pk-pb-lahore', country: 'Pakistan', state: 'Punjab', district: 'Lahore', city: 'Lahore', area: 'Model Town', latitude: 31.5204, longitude: 74.3587, timezone: 'Asia/Karachi' },
  { id: 'pk-isb-islamabad', country: 'Pakistan', state: 'Islamabad Capital', district: 'Islamabad', city: 'Islamabad', area: 'Faisal Masjid Area', latitude: 33.7294, longitude: 73.0372, timezone: 'Asia/Karachi' },
  // Saudi Arabia
  { id: 'sa-mk-makkah', country: 'Saudi Arabia', state: 'Makkah Region', district: 'Makkah', city: 'Makkah', area: 'Al-Haram', latitude: 21.4225, longitude: 39.8262, timezone: 'Asia/Riyadh' },
  { id: 'sa-md-madinah', country: 'Saudi Arabia', state: 'Madinah Region', district: 'Madinah', city: 'Madinah', area: 'Al-Masjid an-Nabawi', latitude: 24.4672, longitude: 39.6111, timezone: 'Asia/Riyadh' },
  { id: 'sa-ry-riyadh', country: 'Saudi Arabia', state: 'Riyadh Region', district: 'Riyadh', city: 'Riyadh', area: 'Central', latitude: 24.7136, longitude: 46.6753, timezone: 'Asia/Riyadh' },
  // UAE & Malaysia
  { id: 'ae-du-dubai', country: 'United Arab Emirates', state: 'Dubai', district: 'Dubai', city: 'Dubai', area: 'Deira', latitude: 25.276987, longitude: 55.296249, timezone: 'Asia/Dubai' },
  { id: 'my-kl-kualalumpur', country: 'Malaysia', state: 'Federal Territory', district: 'Kuala Lumpur', city: 'Kuala Lumpur', area: 'Central', latitude: 3.139, longitude: 101.6869, timezone: 'Asia/Kuala_Lumpur' },
  // DST-Observing Countries (United Kingdom, United States, Australia)
  { id: 'gb-ldn-london', country: 'United Kingdom', state: 'England', district: 'Greater London', city: 'London', area: 'Whitechapel', latitude: 51.5177, longitude: -0.0657, timezone: 'Europe/London' },
  { id: 'gb-wm-birmingham', country: 'United Kingdom', state: 'England', district: 'West Midlands', city: 'Birmingham', area: 'Small Heath', latitude: 52.473, longitude: -1.8569, timezone: 'Europe/London' },
  { id: 'us-ny-nyc', country: 'United States', state: 'New York', district: 'Queens', city: 'New York', area: 'Jackson Heights', latitude: 40.7557, longitude: -73.8831, timezone: 'America/New_York' },
  { id: 'us-il-chicago', country: 'United States', state: 'Illinois', district: 'Cook County', city: 'Chicago', area: 'Devon Ave', latitude: 41.9979, longitude: -87.6948, timezone: 'America/Chicago' },
  { id: 'us-ca-la', country: 'United States', state: 'California', district: 'Los Angeles', city: 'Los Angeles', area: 'Central', latitude: 34.0522, longitude: -118.2437, timezone: 'America/Los_Angeles' },
  { id: 'au-nsw-sydney', country: 'Australia', state: 'New South Wales', district: 'Sydney Metro', city: 'Sydney', area: 'Lakemba', latitude: -33.9192, longitude: 151.0757, timezone: 'Australia/Sydney' },
];

export const DEFAULT_LOCATION_ENTRY: LocationEntry = LOCATION_DATABASE[0];

export const ALL_IANA_TIMEZONES = [
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST · UTC+5:30)' },
  { value: 'Asia/Dhaka', label: 'Asia/Dhaka (BST · UTC+6:00)' },
  { value: 'Asia/Karachi', label: 'Asia/Karachi (PKT · UTC+5:00)' },
  { value: 'Asia/Riyadh', label: 'Asia/Riyadh (AST · UTC+3:00)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST · UTC+4:00)' },
  { value: 'Asia/Kuala_Lumpur', label: 'Asia/Kuala_Lumpur (MYT · UTC+8:00)' },
  { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB · UTC+7:00)' },
  { value: 'Asia/Singapore', label: 'Asia/Singapore (SGT · UTC+8:00)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST · Auto DST)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST · Auto DST)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT · Auto DST)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST/CDT · Auto DST)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT · Auto DST)' },
  { value: 'America/Toronto', label: 'America/Toronto (EST/EDT · Auto DST)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT · Auto DST)' },
];

export function getCountries(): string[] {
  return Array.from(new Set(LOCATION_DATABASE.map((l) => l.country)));
}

export function getStates(country: string): string[] {
  return Array.from(
    new Set(LOCATION_DATABASE.filter((l) => l.country === country).map((l) => l.state))
  );
}

export function getDistricts(country: string, state: string): string[] {
  return Array.from(
    new Set(
      LOCATION_DATABASE.filter((l) => l.country === country && l.state === state).map(
        (l) => l.district
      )
    )
  );
}

export function getCities(country: string, state: string, district: string): string[] {
  return Array.from(
    new Set(
      LOCATION_DATABASE.filter(
        (l) => l.country === country && l.state === state && l.district === district
      ).map((l) => l.city)
    )
  );
}

export function getAreas(
  country: string,
  state: string,
  district: string,
  city: string
): LocationEntry[] {
  return LOCATION_DATABASE.filter(
    (l) =>
      l.country === country &&
      l.state === state &&
      l.district === district &&
      l.city === city
  );
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function findNearestLocation(
  latitude: number,
  longitude: number
): { entry: LocationEntry; distanceKm: number } {
  let best = LOCATION_DATABASE[0];
  let bestDist = Infinity;
  for (const item of LOCATION_DATABASE) {
    const d = haversineKm(latitude, longitude, item.latitude, item.longitude);
    if (d < bestDist) {
      bestDist = d;
      best = item;
    }
  }
  return { entry: best, distanceKm: bestDist };
}

export function formatLocationSummary(loc: {
  area?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
}): string {
  const parts = [loc.area, loc.city, loc.state, loc.country]
    .map((p) => (p || '').trim())
    .filter(Boolean);
  return Array.from(new Set(parts)).join(', ');
}
