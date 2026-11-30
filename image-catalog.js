import {plantImages} from './plant-images.js';
import {packageImages} from './package-images.js';

const assignments = {
  'commons-zeigerpflanzen/butterbur':'butterbur',
  'commons-zeigerpflanzen/autumnCrocus':'autumnCrocus',
  'commons-zeigerpflanzen/arum':'arum',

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
  'archiv/knospenzeichnung':'ash',
};

const availableImages = [...plantImages, ...packageImages];

export function imagesFor(id, images = availableImages) {
  return images.filter(image => assignments[image.gruppe] === id)
    .sort((a,b) => Number(b.hauptbild) - Number(a.hauptbild));
}
