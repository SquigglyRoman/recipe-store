// One-off: converts the old layout (recipes/recipes.json plus folders) into the data branch layout,
// shrinking the pictures on the way. Needs ImageMagick. Usage: node convert-to-data.mjs <source> <target>
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [source, target] = process.argv.slice(2);
if (!source || !target) throw new Error('Usage: node convert-to-data.mjs <source repo> <target dir>');

const index = JSON.parse(readFileSync(join(source, 'recipes/recipes.json'), 'utf8'));
const fileName = (url) => decodeURIComponent(basename(url.replace(/%(?![0-9a-f]{2})/gi, '%25')));
const problems = [];

for (const { metadata, path, recipeFileUrl, thumbnailUrl } of index) {
	const from = join(source, path);
	const to = join(target, path);
	const pdf = fileName(recipeFileUrl);
	if (!existsSync(join(from, pdf))) {
		problems.push(`${path}: missing ${pdf}`);
		continue;
	}
	mkdirSync(to, { recursive: true });
	copyFileSync(join(from, pdf), join(to, pdf));

	let image;
	if (thumbnailUrl) {
		const original = fileName(thumbnailUrl);
		if (existsSync(join(from, original))) {
			image = 'thumbnail.webp';
			// Same bounds as shrinkImage in the app: at most 640x960, never enlarged.
			execFileSync('magick', [
				`${join(from, original)}[0]`,
				...['-auto-orient', '-resize', '640x960>', '-strip', '-quality', '80'],
				join(to, image)
			]);
		} else {
			problems.push(`${path}: missing picture ${original}`);
		}
	}

	const data = {
		name: metadata.name,
		tags: [...new Set(metadata.tags.map((tag) => tag.trim()).filter(Boolean))],
		pdf,
		image,
		url: metadata.url
	};
	writeFileSync(join(to, 'recipe.json'), JSON.stringify(data, null, 2) + '\n');
}

console.log(`Converted ${index.length - problems.filter((p) => !p.includes('picture')).length} of ${index.length} recipes`);
if (problems.length) {
	console.log(problems.join('\n'));
	process.exitCode = 1;
}
