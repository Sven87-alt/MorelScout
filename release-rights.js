import {packageImages} from './package-images.js';
import {plantImages} from './plant-images.js';

// Restore providers only after the permission and required attribution are filed.
export const esriImageryApproved = false;
export const bfnLandscapesApproved = false;

const pendingImages = new Set([...packageImages,...plantImages]
  .filter(image => !image.author || !image.license)
  .map(image => image.pfad));

export const isEditorialImageShown = path => !pendingImages.has(path);
