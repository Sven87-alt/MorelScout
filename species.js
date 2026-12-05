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
];

export const indicatorGroups = ['limeIndicators','wetIndicators','seasonIndicators','treeIndicators','acidIndicators'];
const groups = {
  limeIndicators: ['wildGarlic','hepatica','woodMercury','primrose','orchid'],
  wetIndicators: ['wildGarlic','celandine','butterbur','horsetail','alder','arum'],
  seasonIndicators: ['apple','sloe','pear','stoneFruit','dandelion','anemone','celandine','coltsfoot','wildCherry','hepatica','ivy','lilyOfValley','autumnCrocus','foxglove'],
  treeIndicators: ['ash','alder','elm','oak','poplar','wildCherry','birch','conifers','apple','pear','stoneFruit'],
  acidIndicators: ['bilberry'],
};
export function speciesForFilter(filter) {
  if (filter === 'all') return species;
  if (filter === 'plants') return species.filter(([category]) => ['plants','trees'].includes(category));
  if (filter === 'trees') return species.filter(([category,id]) => category === 'trees' || id === 'apple');
  if (groups[filter]) return species.filter(([,id]) => groups[filter].includes(id));
  return species.filter(([category]) => category === filter);
}
