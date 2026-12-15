// The same photo chosen as the main image and as a gallery image gets uploaded
// twice under different random names, so the storefront can't tell the copies
// apart. Catch it here, while we still have the original File objects.

export const isSameFile = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

/** Adds picked files to the gallery, skipping the main image and files already in it. */
export const addGalleryFiles = (gallery: File[], picked: File[], main: File | null) => {
  const next = [...gallery];
  let skipped = 0;
  for (const file of picked) {
    if ((main && isSameFile(file, main)) || next.some((existing) => isSameFile(existing, file))) {
      skipped += 1;
      continue;
    }
    next.push(file);
  }
  return { files: next, skipped };
};

/** Drops gallery files that match a newly chosen main image. */
export const removeMainFromGallery = (gallery: File[], main: File | null) => {
  if (!main) return { files: gallery, skipped: 0 };
  const files = gallery.filter((file) => !isSameFile(file, main));
  return { files, skipped: gallery.length - files.length };
};

export const DUPLICATE_IMAGE_MESSAGE =
  "That image is already the main image or in the gallery, so it was skipped.";
