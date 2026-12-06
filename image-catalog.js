import {plantImages, commonsPlantImages} from './plant-images.js';
import {packageImages} from './package-images.js';

const assignments = {
  'commons-zeigerpflanzen/butterbur':'butterbur',
  'commons-zeigerpflanzen/autumnCrocus':'autumnCrocus',
  'commons-zeigerpflanzen/arum':'arum',
  'commons-zeigerpflanzen/maple':'maple',
  'commons-zeigerpflanzen/willow':'willow',
  'commons-zeigerpflanzen/sheepSorrel':'sheepSorrel',
  'commons-zeigerpflanzen/wavyHairGrass':'wavyHairGrass',
  'commons-zeigerpflanzen/heather':'heather',
  'commons-zeigerpflanzen/bilberry':'bilberry',
  'commons-zeigerpflanzen/stoneFruit':'stoneFruit',
  'commons-zeigerpflanzen/meadowsweet':'meadowsweet',
  'commons-zeigerpflanzen/touchMeNot':'touchMeNot',
  'commons-zeigerpflanzen/marshMarigold':'marshMarigold',
  'commons-zeigerpflanzen/whiteHelleborine':'whiteHelleborine',
  'commons-zeigerpflanzen/mezereon':'mezereon',
  'commons-zeigerpflanzen/cowslip':'cowslip',
  'commons-zeigerpflanzen/woodMercury':'woodMercury',
  'commons-zeigerpflanzen/hepatica':'hepatica',

  'begleitpflanzen/oak':'oak',
  'begleitpflanzen/alder':'alder',
  'begleitpflanzen/elm':'elm',
  'begleitpflanzen/foxglove':'foxglove',

  'pflanzen/nadelbaeume':'conifers',
  'pflanzen/wildkirsche':'wildCherry',
  'pflanzen/birne':'pear',
  'pflanzen/schlehe':'sloe',
  'pflanzen/huflattich':'coltsfoot',
  'pflanzen/apfel':'apple',
  'pflanzen/loewenzahn':'dandelion',
  'pflanzen/pappel':'poplar',
  'pflanzen/birke':'birch',
  'pflanzen/herbstzeitlose':'autumnCrocus',
  'pflanzen/buschwindroeschen':'anemone',
  'pflanzen/scharbockskraut':'celandine',
  'pflanzen/esche':'ash',
  'pflanzen/aronstab':'arum',
  'pflanzen/efeu':'ivy',
  'pflanzen/baerlauch':'wildGarlic',
  'pflanzen/schachtelhalm':'horsetail',
  'pilze/fruehjahrslorchel':'falseMorel',
  'pilze/spitzmorchel':'blackMorel',
  'pilze/boehmische_verpel':'thimbleCap',
  'pilze/kaeppchenmorchel':'halfFree',
  'pilze/gelbe_riesenlorchel':'giantFalseMorel',
  'illustrationen/maigloeckchen':'lilyOfValley',
};

const availableImages = [...plantImages, ...packageImages, ...commonsPlantImages];

export function imagesFor(id, images = availableImages) {
  return images.filter(image => assignments[image.gruppe] === id)
    .sort((a,b) => Number(b.hauptbild) - Number(a.hauptbild));
}
