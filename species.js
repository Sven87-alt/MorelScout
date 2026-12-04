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
];

export const indicatorGroups = ['limeIndicators', 'blackIndicators', 'seasonIndicators'];

const blackMorelIndicators = new Set(['coltsfoot', 'butterbur', 'foxglove']);
const seasonalIndicators = new Set(['apple', 'sloe', 'pear', 'stoneFruit', 'dandelion']);

export function speciesForFilter(filter) {
  if (filter === 'all') return species;
  if (filter === 'plants') return [...new Map(indicatorGroups.flatMap(group => speciesForFilter(group)).map(row => [row[1], row])).values()];
  if (filter === 'trees') return species.filter(([category,id]) => category === 'trees' || id === 'apple');
  if (!indicatorGroups.includes(filter)) return species.filter(([category]) => category === filter);
  return species.filter(([category, id]) => {
    if (['ash','alder','elm','oak'].includes(id)) return filter === 'limeIndicators';
    if (category !== 'plants') return false;
    if (blackMorelIndicators.has(id)) return filter === 'blackIndicators';
    if (seasonalIndicators.has(id)) return filter === 'seasonIndicators';
    return filter === 'limeIndicators';
  });
}
