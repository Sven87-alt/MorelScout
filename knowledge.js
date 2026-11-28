export const references = {
  richard:['Franck Richard et al.',2015,'True morels (Morchella, Pezizales) of Europe and North America: evolutionary relationships inferred from multilocus data and a unified taxonomy','https://doi.org/10.3852/14-166'],
  odonnell:["Kerry O’Donnell et al.",2011,'Phylogeny and historical biogeography of true morels (Morchella) reveals an early Cretaceous origin and high continental endemism and provincialism in the Holarctic','https://doi.org/10.1016/j.fgb.2010.09.006'],
  soilgrids:['Laura Poggio et al.',2021,'SoilGrids 2.0: producing soil information for the globe with quantified spatial uncertainty','https://doi.org/10.5194/soil-7-217-2021'],
  era5:['Joaquín Muñoz-Sabater et al.',2021,'ERA5-Land: a state-of-the-art global reanalysis dataset for land applications','https://doi.org/10.5194/essd-13-4349-2021'],
  topography:['Jonathan Bennie et al.',2008,'Slope, aspect and climate: spatially explicit and implicit models of topographic microclimate in chalk grassland','https://doi.org/10.1016/j.ecolmodel.2008.06.017'],
  dwd:['Deutscher Wetterdienst',null,'Climate Data Center: Phänologische Beobachtungen in Deutschland','https://opendata.dwd.de/climate_environment/CDC/observations_germany/phenology/'],
  flora:['Bundesamt für Naturschutz',null,'FloraWeb: Daten und Informationen zu Wildpflanzen Deutschlands','https://www.floraweb.de/'],
  law:['Bundesministerium der Justiz und Bundesamt für Justiz',2005,'Bundesartenschutzverordnung, § 2 und Anlage 1','https://www.gesetze-im-internet.de/bartschv_2005/'],
  outbreak:['Centers for Disease Control and Prevention (MMWR)',2024,'Outbreak Linked to Morel Mushroom Consumption — Montana, 2023','https://pubmed.ncbi.nlm.nih.gov/?term=Outbreak+Linked+to+Morel+Mushroom+Consumption+Montana+2023'],
};

// Only these chapters are used by the reader. References support the stated
// scope of the relevant paragraphs, rather than every claim on the page.
export const chapters = [
  ['biology',2,['richard','odonnell']],
  ['yellowHabitats',2,['richard']],
  ['blackHabitats',2,['richard','odonnell']],
  ['geology',2,['soilgrids']],
  ['water',2,['era5']],
  ['phenology',2,['dwd'],'phenology'],
  ['plants',2,['flora']],
  ['microclimate',2,['topography']],
  ['fieldNotes',4,[],'field'],
  ['method',2,['law']],
  ['identification',2,['richard','outbreak']],
];

export const tables = {
  phenology:['sloe','pear','appleEnd'],
  field:['march','thirteen','late'],
};
