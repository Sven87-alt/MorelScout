// Wikimedia Commons files and their individual credits.
export const fungiImages = {
  "thimbleConica": {
    "action": "append",
    "photos": [
      {
        "path": "bilder/pilzpaket/thimbleConica/1.jpg",
        "file": "Verpa_conica_264521883.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/thimbleConica/1.webp",
        "author": "Michael Hennig",
        "license": "CC0 1.0"
      },
      {
        "path": "bilder/pilzpaket/thimbleConica/2.jpg",
        "file": "Verpa_conica_Pukhivka.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/thimbleConica/2.webp",
        "author": "Аимаина хикари",
        "license": "CC0 1.0"
      },
      {
        "path": "bilder/pilzpaket/thimbleConica/3.jpg",
        "file": "Verpa_conica_free_cap.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/thimbleConica/3.webp",
        "author": "GLJIVARSKO DRUSTVO NIS, SERBIA",
        "license": "CC BY 2.0"
      }
    ]
  },
  "giantFalseMorel": {
    "action": "append",
    "photos": [
      {
        "path": "bilder/pilzpaket/giantFalseMorel/1.jpg",
        "file": "Riesenlorchel_Gyromitra_gigas.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/giantFalseMorel/1.webp",
        "author": "Holger Krisp",
        "license": "CC BY 3.0"
      }
    ]
  },
  "falseMorel": {
    "action": "replace",
    "photos": [
      {
        "path": "bilder/pilzpaket/falseMorel/1.jpg",
        "file": "Ruhland,_Grenzstr.,_Wald_zur_Autobahn_bei_Hausnr._13,_Frühjahrs-Lorchel,_Frühling,_04.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/falseMorel/1.webp",
        "author": "Wilhelm Zimmerling PAR",
        "license": "CC BY-SA 4.0"
      },
      {
        "path": "bilder/pilzpaket/falseMorel/2.jpg",
        "file": "Ruhland,_Grenzstr.,_Wald_zur_Autobahn_bei_Hausnr._13,_Frühjahrs-Lorchel,_Frühling,_02.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/falseMorel/2.webp",
        "author": "Wilhelm Zimmerling PAR",
        "license": "CC BY-SA 4.0"
      }
    ]
  },
  "stGeorgesMushroom": {
    "action": "add",
    "photos": [
      {
        "path": "bilder/pilzpaket/stGeorgesMushroom/1.jpg",
        "file": "Maipilz_Calocybe_gambosa_2.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/stGeorgesMushroom/1.webp",
        "author": "Holger Krisp",
        "license": "CC BY 4.0"
      },
      {
        "path": "bilder/pilzpaket/stGeorgesMushroom/2.jpg",
        "file": "Maipilz_Calocybe_gambosa.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/stGeorgesMushroom/2.webp",
        "author": "Holger Krisp",
        "license": "CC BY 3.0"
      }
    ]
  },
  "halfFree": {
    "action": "replace",
    "photos": [
      {
        "path": "bilder/pilzpaket/halfFree/1.jpg",
        "file": "Käppchen_Morchel_Morchella_gigas_2.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/halfFree/1.webp",
        "author": "Holger Krisp",
        "license": "CC BY 4.0"
      },
      {
        "path": "bilder/pilzpaket/halfFree/2.jpg",
        "file": "Morchella_gigas.jpg",
        "preview": "previews/v2/240/bilder/pilzpaket/halfFree/2.webp",
        "author": "Lebrac",
        "license": "CC BY-SA 3.0"
      }
    ]
  }
};

const profileIllustrations = Object.freeze({
  giantFalseMorel:['giant-false-morel',1254],
  falseMorel:['false-morel',1254],
  veinedCup:['veined-cup',1254],
  halfFree:['half-free-morel',1254],
  thimbleConica:['verpa-conica',1254],
  thimbleCap:['verpa-bohemica',1254],
  yellowMorel:['yellow-morel',1312],
  blackMorel:['black-morel',1235],
});

export function illustratedProfilePhotos(id, photos) {
  const entry = profileIllustrations[id];
  if (!entry) return photos;
  const [name,width] = entry;
  const path = 'assets/mycology/'+name;
  return [{path:path+'.webp',mobile:path+'-800.webp',width,illustration:true},...photos];
}
