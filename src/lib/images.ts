export const MAX_WIDTH = 640;
export const MAX_HEIGHT = 960;

export function fitWithin(width: number, height: number) {
	const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
	return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Downscales a picture to thumbnail size before it is uploaded. */
export async function shrinkImage(file: File): Promise<File> {
	const bitmap = await createImageBitmap(file);
	const { width, height } = fitWithin(bitmap.width, bitmap.height);
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
	bitmap.close();

	const encode = (type: string) =>
		new Promise<Blob>((resolve, reject) =>
			canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Encoding failed'))), type, 0.8)
		);
	let blob = await encode('image/webp');
	// Browsers that cannot write WebP silently return PNG instead.
	if (blob.type !== 'image/webp') blob = await encode('image/jpeg');
	const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
	// A unique name, so caches never serve the previous picture.
	return new File([blob], `thumbnail-${Date.now()}.${extension}`, { type: blob.type });
}
