// Category, translation ID, scientific name and original photo IDs.
export const species = [
  ["morels", "yellowMorel", "Morchella esculenta agg.", [1771, 1773, 1778, 1753, 1926, 1822]],
  ["morels", "blackMorel", "Morchella sect. Distantes", [1777, 2015]],
  ["companionFungi", "stGeorgesMushroom", "Calocybe gambosa", []],
  ["morels", "halfFree", "Morchella semilibera", []],
  ["lookalikes", "falseMorel", "Gyromitra esculenta", []],
  ["lookalikes", "giantFalseMorel", "Gyromitra gigas", []],
  ["lookalikes", "thimbleCap", "Verpa bohemica", []],
  ["plants", "wildGarlic", "Allium ursinum", [1746]],
  ["plants", "primrose", "Primula sp.", [2321]],
  ["plants", "orchid", "Orchis sp.", [1823, 1824]],
  ["trees", "ash", "Fraxinus excelsior", []],
  ["trees", "alder", "Alnus spp.", []],
  ["trees", "elm", "Ulmus spp.", []],
  ["trees", "oak", "Quercus spp.", []],
  ["trees", "poplar", "Populus spp.", []],
  ["trees", "wildCherry", "Prunus avium", [2148]],
  ["trees", "birch", "Betula spp.", []],
  ["trees", "maple", "Acer spp.", []],
  ["trees", "willow", "Salix spp.", []],
  ["plants", "celandine", "Ficaria verna", []],
  ["plants", "anemone", "Anemone nemorosa", []],
  ["plants", "horsetail", "Equisetum spp.", []],
  ["plants", "ivy", "Hedera helix", []],
  ["morels", "veinedCup", "Disciotis venosa", [1747, 1780, 1781, 2343]],
  ["lookalikes", "thimbleConica", "Verpa conica", []],
  ["plants", "lilyOfValley", "Convallaria majalis", []],
  ["plants", "autumnCrocus", "Colchicum autumnale", []],
  ["trees", "conifers", "Pinophyta", []],
  ["plants", "arum", "Arum maculatum", []],
  ["plants", "sloe", "Prunus spinosa", []],
  ["plants", "apple", "Malus domestica", []],
  ["plants", "pear", "Pyrus communis", []],
  ["plants", "stoneFruit", "Prunus spp.", []],
  ["plants", "dandelion", "Taraxacum spp.", []],
  ["plants", "coltsfoot", "Tussilago farfara", []],
  ["plants", "butterbur", "Petasites hybridus", []],
  ["plants", "foxglove", "Digitalis spp.", []],
  ["plants", "hepatica", "Hepatica nobilis", []],
  ["plants", "woodMercury", "Mercurialis perennis", []],
  ["plants", "bilberry", "Vaccinium myrtillus", []],
  ["plants", "cowslip", "Primula veris", []],
  ["plants", "mezereon", "Daphne mezereum", []],
  ["plants", "whiteHelleborine", "Cephalanthera damasonium", []],
  ["plants", "marshMarigold", "Caltha palustris", []],
  ["plants", "touchMeNot", "Impatiens noli-tangere", []],
  ["plants", "meadowsweet", "Filipendula ulmaria", []],
  ["plants", "heather", "Calluna vulgaris", []],
  ["plants", "wavyHairGrass", "Deschampsia flexuosa", []],
  ["plants", "sheepSorrel", "Rumex acetosella", []],
];

export const indicatorGroups = ['limeIndicators','wetIndicators','seasonIndicators','blackIndicators','acidIndicators'];
const groups = {
  limeIndicators: ['wildGarlic','hepatica','woodMercury','primrose','orchid','cowslip','mezereon','whiteHelleborine'],
  wetIndicators: ['wildGarlic','celandine','butterbur','horsetail','alder','arum','autumnCrocus','marshMarigold','touchMeNot','meadowsweet'],
  seasonIndicators: ['apple','sloe','pear','stoneFruit','dandelion','anemone','celandine','wildCherry','hepatica','ivy','lilyOfValley'],
  blackIndicators: ['coltsfoot','butterbur','foxglove'],
  acidIndicators: ['bilberry','heather','wavyHairGrass','sheepSorrel'],
};
export function speciesForFilter(filter) {
  if (filter === 'all') return species;
  if (filter === 'plants') return species.filter(([category]) => category === 'plants');
  if (filter === 'trees') return species.filter(([category,id]) => category === 'trees' || id === 'apple');
  if (groups[filter]) return species.filter(([,id]) => groups[filter].includes(id));
  return species.filter(([category]) => category === filter);
}
