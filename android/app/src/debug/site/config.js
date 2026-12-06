// Set these public values after deploying and verifying all Supabase migrations.
// Never put a service-role key or database password here.
export const services = Object.freeze({
  habitatCatalogUrl: './habitat-data/manifest.json',
  habitatCatalogRegions: [{url:'./habitat-data-brandenburg/manifest.json',bounds:[11.2,51.3,14.9,53.7]}],
  habitatCatalogBirchUrl: './habitat-data-birken-deutschland/manifest.json',
  habitatCatalogGermanyUrl: './habitat-data-deutschland/manifest.json',
  nominatimUrl: 'https://nominatim.openstreetmap.org/',
  memberUrl: location.origin + '/__acceptance',
  memberKey: 'offline-test',
  supabaseUrl: location.origin + '/__acceptance',
  supabasePublishableKey: 'offline-test',
});
