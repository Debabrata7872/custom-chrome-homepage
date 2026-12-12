// Shared utility functions

/**
 * Returns today's date as a YYYY-MM-DD string in local time.
 */
export const getTodayStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Compresses an image data URL to a smaller size using HTML Canvas.
 * @param {string} base64Str - The original base64 data URL.
 * @param {number} maxWidth - Maximum width of the compressed image.
 * @param {number} maxHeight - Maximum height of the compressed image.
 * @param {number} quality - Image quality (0.0 to 1.0).
 * @returns {Promise<string>} The compressed base64 data URL (JPEG).
 */
export const compressImage = (base64Str, maxWidth = 1920, maxHeight = 1080, quality = 0.7) => {
  return new Promise((resolve) => {
    const img = new Image();
    img.src = base64Str;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      // Maintain aspect ratio
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }
      if (height > maxHeight) {
        width = Math.round((width * maxHeight) / height);
        height = maxHeight;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      // Convert to JPEG with quality compression
      const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
      resolve(compressedDataUrl);
    };
    img.onerror = () => {
      // Return original if image loading fails
      resolve(base64Str);
    };
  });
};

/**
 * Fetches a remote image (when CORS allows) and compresses it to a lightweight JPEG data URL for offline caching.
 * Returns null if fetching or compression fails.
 * @param {string} url - Remote image URL.
 * @param {number} maxWidth - Maximum width for cached background.
 * @param {number} maxHeight - Maximum height for cached background.
 * @param {number} quality - JPEG compression quality (0.0 to 1.0).
 * @returns {Promise<string|null>}
 */
export const cacheRemoteImage = async (url, maxWidth = 1280, maxHeight = 720, quality = 0.65) => {
  if (!url) return null;
  if (url.startsWith('data:')) return url;

  try {
    const response = await fetch(url, { mode: 'cors', cache: 'no-cache' });
    if (!response.ok) return null;

    const blob = await response.blob();
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });

    if (typeof dataUrl !== 'string') return null;
    return await compressImage(dataUrl, maxWidth, maxHeight, quality);
  } catch {
    return null;
  }
};
