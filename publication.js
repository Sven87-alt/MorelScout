import {knowledge, species} from './species.js';

// Explicit allowlists for the Pages beta. Add an entry only after the retained
// text and translations have been checked for publication.
const betaSpecies = new Set(['ash','poplar','wildCherry','birch','fir','sloe','apple','pear','stoneFruit','dandelion']);
const betaKnowledge = new Set(['soil','weather','calendar','fieldHabitats','kraichgau2026','fieldSignals']);

export const publishedSpecies = species.filter(([,id]) => betaSpecies.has(id));
export const publishedKnowledge = knowledge.filter(([id]) => betaKnowledge.has(id));

// Keep the original photos available without the draft species assignments.
export const archivePhotos = [...new Set(species.flatMap(([, , ,photos]) => photos))];
