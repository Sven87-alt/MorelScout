export const references = {
  richard:['Franck Richard et al.',2015,'True morels (Morchella, Pezizales) of Europe and North America: evolutionary relationships inferred from multilocus data and a unified taxonomy','https://doi.org/10.3852/14-166'],
  odonnell:["Kerry O’Donnell et al.",2011,'Phylogeny and historical biogeography of true morels (Morchella) reveals an early Cretaceous origin and high continental endemism and provincialism in the Holarctic','https://doi.org/10.1016/j.fgb.2010.09.006'],
  soilgrids:['Laura Poggio et al.',2021,'SoilGrids 2.0: producing soil information for the globe with quantified spatial uncertainty','https://doi.org/10.5194/soil-7-217-2021'],
  era5:['Joaquín Muñoz-Sabater et al.',2021,'ERA5-Land: a state-of-the-art global reanalysis dataset for land applications','https://doi.org/10.5194/essd-13-4349-2021'],
  topography:['Jonathan Bennie et al.',2008,'Slope, aspect and climate: spatially explicit and implicit models of topographic microclimate in chalk grassland','https://doi.org/10.1016/j.ecolmodel.2008.06.017'],
  dwd:['Deutscher Wetterdienst',null,'Climate Data Center: Phänologische Beobachtungen in Deutschland','https://opendata.dwd.de/climate_environment/CDC/observations_germany/phenology/'],
  flora:['Bundesamt für Naturschutz',null,'FloraWeb: Daten und Informationen zu Wildpflanzen Deutschlands','https://www.floraweb.de/'],
  law:['Bundesministerium der Justiz und Bundesamt für Justiz',2005,'Bundesartenschutzverordnung, § 2 und Anlage 1','https://www.gesetze-im-internet.de/bartschv_2005/'],
  neurology:['Philippe Saviuc et al.',2010,'Can morels (Morchella sp.) induce a toxic neurological syndrome?','https://pubmed.ncbi.nlm.nih.gov/?term=Saviuc+Can+morels+induce+a+toxic+neurological+syndrome'],
  outbreak:['Centers for Disease Control and Prevention (MMWR)',2024,'Outbreak Linked to Morel Mushroom Consumption — Montana, 2023','https://pubmed.ncbi.nlm.nih.gov/?term=Outbreak+Linked+to+Morel+Mushroom+Consumption+Montana+2023'],
};

export const groups = [
  ['sites', [
    ['yellowHabitats',3,['richard']],
    ['floodplain',3,[]],
    ['halfFreeHabitats',2,[]],
    ['blackHabitats',3,['richard','odonnell']],
    ['cup',2,[]],
  ]],
  ['conditions', [
    ['geology',2,['soilgrids']],
    ['water',2,['era5']],
    ['microclimate',2,['topography']],
  ]],
  ['season', [
    ['phenology',2,['dwd']],
    ['plants',2,['flora']],
  ]],
  ['field', [
    ['method',4,['law']],
    ['biology',2,['richard','odonnell']],
    ['identification',2,['richard','outbreak','neurology']],
  ]],
];

export const chapters = groups.flatMap(([,items]) => items);

// Photos are selected for the visible development stage, independently of the lexicon.
export const phenologyPhases = [
  {id:'hazel',paragraphs:1},
  {id:'springFlowers',paragraphs:2,photos:[
    ['primrose','photos/2321.jpg'],
    ['anemone','bilder/pflanzen/buschwindroeschen/camera-man-flowers-7902374_1920.jpg'],
    ['celandine','bilder/pflanzen/scharbockskraut/alicja-flower-3339686_1920.jpg'],
  ]},
  {id:'stoneFruit',paragraphs:2,photos:[['cherryBlossom','photos/2148.jpg']]},
  {id:'peak',paragraphs:2,cues:['ash','dandelion','moisture','temperature'],photos:[
    ['appleBlossom','bilder/pflanzen/apfel/pexels-peter-dyllong-2158803154-37042424.jpg'],
    ['dandelion','bilder/pflanzen/loewenzahn/pexels-markusspiske-1036576.jpg'],
  ]},
  {id:'late',paragraphs:3,photos:[
    ['pearBlossom','bilder/pflanzen/birne/pexels-aleksandar-radojkovic-211352419-37048764.jpg'],
  ]},
  {id:'regional',paragraphs:3},
];
