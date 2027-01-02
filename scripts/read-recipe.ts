// Reads a recipe source with Claude Code and writes the draft into a checkout of the data branch.
//
//   node scripts/read-recipe.ts <draft id>          a draft the app committed (used by the Action)
//   node scripts/read-recipe.ts --recipe <id>...    existing recipes, as new drafts
//   node scripts/read-recipe.ts --fail <draft id>   records that the run failed
//
// DATA_DIR is the checkout (default: data). CLAUDE_MODEL overrides the model (default: sonnet), CHROME a browser.
// CHECK_STEPS=1 also flags steps that differ from the source's text.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CARBS, CATEGORIES, KITCHENS } from '../src/lib/models.ts';
import { cleanPage, pageProblems, type Draft, type Flag, type Job } from '../src/lib/recipePage.ts';
import { checkSteps } from '../src/lib/sourceCheck.ts';

const DATA = process.env.DATA_DIR || 'data';
/** Compares the steps with the source's text and flags differences. Off: Claude's reading is trusted. */
const CHECK_STEPS = process.env.CHECK_STEPS === '1';
const BROWSER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
/** Less text than this from a page means it was blocked or is rendered by scripts. */
const ENOUGH_TEXT = 600;

/** A failure whose message is shown in the app. */
class ReadingError extends Error {}

/** Child processes work on untrusted input, so they get no secrets except what Claude needs. */
function environment(extra: string[] = []): NodeJS.ProcessEnv {
	const keep = ['PATH', 'HOME', 'USER', 'LANG', 'TMPDIR', ...extra];
	return Object.fromEntries(keep.flatMap((key) => (process.env[key] ? [[key, process.env[key]]] : [])));
}

function run(command: string, args: string[], options: { cwd?: string; input?: string; timeout?: number } = {}): string {
	return execFileSync(command, args, {
		cwd: options.cwd,
		input: options.input,
		timeout: options.timeout ?? 120_000,
		env: environment(command === 'claude' ? ['CLAUDE_CODE_OAUTH_TOKEN'] : []),
		encoding: 'utf8',
		maxBuffer: 64 * 1024 * 1024,
		stdio: ['pipe', 'pipe', 'pipe']
	});
}

const readJson = async <T>(path: string): Promise<T> => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path: string, value: unknown) => writeFile(path, JSON.stringify(value, null, 2) + '\n');

// ---------------------------------------------------------------- links

function htmlToText(html: string): string {
	// Recipe sites describe the recipe in JSON-LD, which is worth keeping.
	const structured = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
		.map((match) => match[1])
		.filter((json) => /"Recipe"/.test(json));
	const text = html
		.replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<\/(p|div|li|h[1-6]|tr)>|<br\s*\/?>/gi, '\n')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/[ \t]+/g, ' ')
		.replace(/\s*\n\s*/g, '\n')
		.trim();
	return [text, ...structured].join('\n\n');
}

const curl = (url: string, extra: string[] = []) => [
	'-sSL', '--fail', '--compressed', '--max-time', '30', '--max-filesize', '20000000',
	'--proto', '=http,https', '--proto-redir', '=http,https', '-A', BROWSER_AGENT, ...extra, '--url', url
];

function chrome(args: string[]): string {
	const candidates = process.env.CHROME ? [process.env.CHROME] : ['google-chrome', 'chromium', 'chromium-browser'];
	for (const command of candidates) {
		try {
			return run(command, ['--headless=new', '--disable-gpu', '--virtual-time-budget=10000', `--user-agent=${BROWSER_AGENT}`, ...args]);
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
		}
	}
	throw new Error('No Chrome found');
}

function tryGet(get: () => string): string {
	try {
		return get();
	} catch (error) {
		console.warn((error as Error).message);
		return '';
	}
}

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Fetches a page and prints a copy of it, which is kept with the recipe in case the page disappears. */
async function fetchPage(url: string, work: string): Promise<{ text: string; pictures: string[] }> {
	if (!/^https?:\/\/[^\s]+$/i.test(url)) throw new ReadingError('This is not a web link.');

	let html = tryGet(() => run('curl', curl(url)));
	let text = htmlToText(html);
	if (text.length < ENOUGH_TEXT) {
		const rendered = tryGet(() => chrome(['--dump-dom', url]));
		if (htmlToText(rendered).length > text.length) {
			html = rendered;
			text = htmlToText(rendered);
		}
	}
	if (text.length < ENOUGH_TEXT) {
		throw new ReadingError('The site did not let us read it. Print the page to PDF and add that.');
	}

	const pdf = join(work, 'source.pdf');
	const print = (target: string) => tryGet(() => chrome(['--no-pdf-header-footer', `--print-to-pdf=${pdf}`, target]));
	print(url);
	const printed = tryGet(() => run('pdftotext', [pdf, '-']));
	if (printed.length < ENOUGH_TEXT) {
		// The browser was turned away: keep the text alone.
		const plain = join(work, 'plain.html');
		await writeFile(plain, `<!doctype html><meta charset="utf-8"><p>${escapeHtml(url)}</p><pre style="white-space:pre-wrap">${escapeHtml(text)}</pre>`);
		print(`file://${plain}`);
		await stat(pdf);
	}

	const found = [
		...html.matchAll(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/gi),
		...html.matchAll(/"image"\s*:\s*\[?\s*(?:\{[^}]*?"url"\s*:\s*)?"([^"]+)"/g)
	].map((match) => match[1].replace(/&amp;/g, '&').replace(/\\\//g, '/'));
	const pictures = [...new Set(found)].flatMap((source, i) => {
		const address = URL.parse(source, url)?.href;
		const file = join(work, `download-${i}`);
		if (!address || !/^https?:/.test(address) || i > 5) return [];
		return tryGet(() => (run('curl', curl(address, ['-o', file])), file)) ? [file] : [];
	});
	return { text, pictures };
}

// ---------------------------------------------------------------- pictures

/** ImageMagick's name for the format, from the first bytes; other files are not handed to it. */
async function imageFormat(file: string): Promise<string | null> {
	const head = (await readFile(file)).subarray(0, 12);
	if (head[0] === 0xff && head[1] === 0xd8) return 'jpeg';
	if (head.subarray(1, 4).toString() === 'PNG') return 'png';
	if (head.subarray(8, 12).toString() === 'WEBP') return 'webp';
	return null;
}

/** Shrinks the usable ones to thumbnail size, like the app does with uploads. */
async function pictures(files: string[], work: string): Promise<string[]> {
	const usable: { source: string; area: number }[] = [];
	const seen = new Set<number>();
	for (const file of files) {
		const format = await imageFormat(file);
		if (!format) continue;
		const size = tryGet(() => run('identify', ['-format', '%w %h %[colorspace]', `${format}:${file}[0]`]));
		const [width, height, colors] = size.split(' ');
		const [w, h] = [Number(width), Number(height)];
		const bytes = (await stat(file)).size;
		// Leaves out icons, banners, masks and repeats.
		if (w < 250 || h < 200 || w / h > 2.5 || h / w > 2.5 || colors === 'Gray' || seen.has(bytes)) continue;
		seen.add(bytes);
		usable.push({ source: `${format}:${file}[0]`, area: w * h });
	}
	const chosen = usable.sort((a, b) => b.area - a.area).slice(0, 4);
	return chosen.map(({ source }, i) => {
		const name = `image-${i + 1}.webp`;
		run('convert', [source, '-auto-orient', '-resize', '640x960>', '-strip', '-quality', '80', join(work, name)]);
		return name;
	});
}

// ---------------------------------------------------------------- Claude

interface Result extends Omit<Draft, 'images' | 'image'> {
	image: string | null;
}

function resultProblems(result: Partial<Result>, images: string[]): string[] {
	const problems = pageProblems(result.page);
	if (typeof result.name !== 'string' || !result.name.trim()) problems.push('name is missing');
	if (!Array.isArray(result.tags) || !result.tags.every((tag) => typeof tag === 'string')) problems.push('tags must be a list of strings');
	if (!Array.isArray(result.categories) || !result.categories.some((c) => (CATEGORIES as readonly string[]).includes(c))) {
		problems.push(`categories needs at least one of ${CATEGORIES.join(', ')}`);
	}
	for (const [key, allowed] of [['carbs', CARBS], ['kitchens', KITCHENS]] as const) {
		const values = result[key];
		if (!Array.isArray(values) || !values.every((value) => (allowed as readonly string[]).includes(value))) {
			problems.push(`${key} must be a list with only ${allowed.join(', ')}`);
		}
	}
	if (result.image && !images.includes(result.image)) problems.push('image must be one of the image files or null');
	if (!Array.isArray(result.flags) || !result.flags.every((flag) => typeof flag?.message === 'string')) problems.push('flags must be a list of { message, quote? }');
	return problems;
}

async function askClaude(work: string, images: string[], instructions?: string): Promise<Result> {
	let prompt = await readFile(new URL('prompt.md', import.meta.url), 'utf8');
	// Part of the prompt, not a file: everything in the folder counts as material.
	if (instructions) prompt += `\n## The user's instructions\n\n${instructions}\n`;
	let problems: string[] = [];
	for (let attempt = 1; attempt <= 2; attempt++) {
		const retry = problems.length
			? `\n\n## Correct your previous result\n\n\`result.json\` has these problems, fix them:\n${problems.map((p) => `- ${p}`).join('\n')}`
			: '';
		try {
			// Only reading and writing, and only inside the work folder.
			run(
				'claude',
				[
					'-p', '--restricted', '--strict-mcp-config', '--no-session-persistence',
					'--tools', 'Read,Write', '--allowedTools', 'Read,Write', '--permission-mode', 'acceptEdits',
					'--model', process.env.CLAUDE_MODEL || 'sonnet'
				],
				{ cwd: work, input: prompt + retry, timeout: 900_000 }
			);
		} catch (error) {
			const output = (error as { stdout?: string }).stdout?.trim();
			console.error(output || error);
			throw new ReadingError(
				/limit/i.test(output ?? '') ? 'The Claude usage limit is reached. Try again later.' : 'Claude could not be run. See the log of the Action.'
			);
		}
		try {
			const result = await readJson<Result>(join(work, 'result.json'));
			problems = resultProblems(result, images);
			if (!problems.length) return result;
		} catch (error) {
			problems = [`result.json is missing or not valid JSON: ${(error as Error).message}`];
		}
		console.warn(problems);
	}
	throw new ReadingError('Claude did not produce a usable result.');
}

// ---------------------------------------------------------------- the draft

interface StoredRecipe {
	name: string;
	tags: string[];
	categories: string[];
	carbs?: string[];
	kitchens?: string[];
	pdf: string;
}

async function knownTags(): Promise<string[]> {
	const counts = new Map<string, number>();
	for (const id of await readdir(join(DATA, 'recipes'))) {
		const { tags } = await readJson<StoredRecipe>(join(DATA, 'recipes', id, 'recipe.json'));
		for (const tag of tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
	}
	return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 60).map(([tag]) => tag);
}

async function read(folder: string, job: Job, work: string): Promise<Draft> {
	const recipe = job.recipe
		? await readJson<StoredRecipe>(join(DATA, 'recipes', job.recipe, 'recipe.json'))
		: undefined;

	let pageText = '';
	let downloads: string[] = [];
	if (recipe) {
		await copyFile(join(DATA, 'recipes', job.recipe!, recipe.pdf), join(work, 'source.pdf'));
	} else if (job.kind === 'pdf') {
		await copyFile(join(folder, 'source.pdf'), join(work, 'source.pdf'));
	} else {
		({ text: pageText, pictures: downloads } = await fetchPage(job.source, work));
	}

	const pdf = join(work, 'source.pdf');
	let pdfText: string;
	try {
		pdfText = run('pdftotext', [pdf, '-']);
		run('pdftoppm', ['-jpeg', '-r', '80', '-f', '1', '-l', '8', pdf, join(work, 'page')]);
	} catch (error) {
		console.error(error);
		throw new ReadingError('The PDF could not be opened.');
	}
	const text = pageText || pdfText;
	await writeFile(join(work, 'source.txt'), text);

	// Also from the printout of a page: not every site names its picture.
	tryGet(() => run('pdfimages', ['-png', '-l', '8', pdf, join(work, 'embedded')]));
	const embedded = (await readdir(work)).filter((name) => name.startsWith('embedded'));
	downloads.push(...embedded.map((name) => join(work, name)));
	const images = await pictures(downloads, work);
	await writeJson(join(work, 'context.json'), {
		source: job.source,
		recipe: recipe && { name: recipe.name, tags: recipe.tags, categories: recipe.categories, carbs: recipe.carbs, kitchens: recipe.kitchens },
		knownTags: await knownTags()
	});

	const result = await askClaude(work, images, job.instructions);
	const page = cleanPage(result.page);
	const flags: Flag[] = [
		...result.flags.map(({ message, quote }) => ({ message, quote })),
		...(CHECK_STEPS ? checkSteps(page, `${text}\n${pdfText}`) : [])
	];

	for (const name of images) await copyFile(join(work, name), join(folder, name));
	if (!recipe && job.kind === 'url') await copyFile(pdf, join(folder, 'source.pdf'));

	return {
		// An existing recipe keeps what was entered by hand.
		name: recipe?.name ?? result.name.trim(),
		tags: recipe?.tags ?? result.tags,
		categories: recipe?.categories ?? result.categories,
		carbs: recipe?.carbs ?? result.carbs,
		kitchens: recipe?.kitchens ?? result.kitchens,
		page,
		flags,
		images,
		image: result.image ?? undefined
	};
}

async function readDraft(id: string): Promise<boolean> {
	const folder = join(DATA, 'drafts', id);
	const job = await readJson<Job>(join(folder, 'job.json'));
	const work = await mkdtemp(join(tmpdir(), 'recipe-'));
	try {
		const draft = await read(folder, job, work);
		const token = process.env.CLAUDE_CODE_OAUTH_TOKEN;
		// The draft is public.
		if (token && JSON.stringify(draft).includes(token)) throw new ReadingError('The result was rejected.');
		await writeJson(join(folder, 'page.draft.json'), draft);
		await writeJson(join(folder, 'job.json'), { ...job, status: 'ready', error: undefined });
		return true;
	} catch (error) {
		console.error(error);
		const message = error instanceof ReadingError ? error.message : 'Reading failed. See the log of the Action.';
		await writeJson(join(folder, 'job.json'), { ...job, status: 'failed', error: message });
		return false;
	} finally {
		await rm(work, { recursive: true, force: true });
	}
}

async function createDraft(recipeId: string): Promise<string> {
	const { pdf } = await readJson<StoredRecipe>(join(DATA, 'recipes', recipeId, 'recipe.json'));
	const id = `${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
	const job: Job = { kind: 'pdf', source: pdf, recipe: recipeId, created: new Date().toISOString(), status: 'reading' };
	await mkdir(join(DATA, 'drafts', id), { recursive: true });
	await writeJson(join(DATA, 'drafts', id, 'job.json'), job);
	return id;
}

const [first, ...rest] = process.argv.slice(2);
if (first === '--recipe' && rest.length) {
	for (const recipeId of rest) {
		const id = await createDraft(recipeId);
		const ok = await readDraft(id);
		console.log(`${ok ? 'ready ' : 'FAILED'} ${recipeId} -> drafts/${id}`);
		if (!ok) process.exitCode = 1;
	}
} else if (first === '--fail' && rest[0]) {
	const path = join(DATA, 'drafts', rest[0], 'job.json');
	await writeJson(path, { ...(await readJson<Job>(path)), status: 'failed', error: 'Reading failed. See the log of the Action.' });
} else if (first && !first.startsWith('-')) {
	// A failed reading is recorded in the draft, which still has to be committed.
	await readDraft(first);
} else {
	console.error('Usage: node scripts/read-recipe.ts <draft id> | --recipe <recipe id>... | --fail <draft id>');
	process.exitCode = 1;
}
