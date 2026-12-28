export const STICK_MODES = Object.freeze([
	'fixed',
	'float-left',
	'float-right',
	'float-both',
]);

const STICK_MODE_STORAGE_KEY = 'driftlock.stick-mode';
const STICK_OPACITY_STORAGE_KEY = 'driftlock.stick-opacity';
const DEFAULT_STICK_OPACITY = 0.75;

export function loadStickMode() {
	try {
		const savedMode = window.localStorage.getItem(STICK_MODE_STORAGE_KEY);
		return STICK_MODES.includes(savedMode) ? savedMode : 'fixed';
	} catch (error) {
		console.warn('Unable to load stick mode from localStorage.', error);
		return 'fixed';
	}
}

export function loadStickOpacity() {
	try {
		const savedOpacity = Number(window.localStorage.getItem(STICK_OPACITY_STORAGE_KEY));
		return Number.isFinite(savedOpacity) && savedOpacity >= 0.15 && savedOpacity <= 1
			? savedOpacity
			: DEFAULT_STICK_OPACITY;
	} catch (error) {
		console.warn('Unable to load stick opacity from localStorage.', error);
		return DEFAULT_STICK_OPACITY;
	}
}

export function saveStickMode(mode) {
	if (!STICK_MODES.includes(mode)) {
		throw new TypeError(`Invalid stick mode: ${mode}`);
	}

	try {
		window.localStorage.setItem(STICK_MODE_STORAGE_KEY, mode);
	} catch (error) {
		console.warn('Unable to save stick mode to localStorage.', error);
	}
}

export function saveStickOpacity(opacity) {
	if (!Number.isFinite(opacity) || opacity < 0.15 || opacity > 1) {
		throw new RangeError(`Stick opacity must be between 0.15 and 1.0: ${opacity}`);
	}

	try {
		window.localStorage.setItem(STICK_OPACITY_STORAGE_KEY, String(opacity));
	} catch (error) {
		console.warn('Unable to save stick opacity to localStorage.', error);
	}
}
