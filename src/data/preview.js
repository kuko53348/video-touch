// data/preview.js — the search/result item handed from a list to the video
// page. The route carries only the id; the metadata (title, thumbnail, the
// page URL the player resolves) travels here so the page paints at once.
let pending = null;

export const setPreview = (item) => {
  pending = item || null;
};

export const getPreview = () => pending;
