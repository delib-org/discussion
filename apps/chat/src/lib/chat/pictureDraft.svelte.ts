/**
 * The pictures on their way into the message in the box: from the paste until
 * their address stands in the text. Whoever owns the text gets each address.
 */
import { PictureTooLarge, picturesAmong, uploadPicture } from './pastePicture';
import { MAX_PICTURES } from './pictures';

export type PictureProblem = 'too-many' | 'too-large' | 'not-a-picture' | 'failed';

export interface PictureUpload {
	id: number;
	/** The picture as it is on this computer, to show meanwhile. */
	preview: string;
}

interface Io {
	groupId: () => string;
	/** How many pictures the text has already. */
	count: () => number;
	addAddress: (address: string) => void;
}

export class PictureDraft {
	uploads = $state<PictureUpload[]>([]);
	problem = $state<PictureProblem | null>(null);
	#nextId = 0;
	#io: Io;

	constructor(io: Io) {
		this.#io = io;
	}

	add(files: File[]) {
		const room = Math.max(0, MAX_PICTURES - this.#io.count() - this.uploads.length);
		this.problem = files.length > room ? 'too-many' : null;
		for (const file of files.slice(0, room)) void this.#upload(file);
	}

	/** Files dropped on the page or chosen with 📎, which can be of any kind. */
	drop(files: File[]) {
		const pictures = picturesAmong(files);
		this.add(pictures);
		if (pictures.length < files.length) this.problem ??= 'not-a-picture';
	}

	remove(id: number) {
		this.uploads = this.uploads.filter((upload) => upload.id !== id);
	}

	/** The text was sent or replaced: what is still on its way does not belong to the next one. */
	reset() {
		this.uploads = [];
		this.problem = null;
	}

	async #upload(file: File) {
		const id = this.#nextId++;
		const preview = URL.createObjectURL(file);
		const isWanted = () => this.uploads.some((upload) => upload.id === id);
		this.uploads = [...this.uploads, { id, preview }];
		try {
			const address = await uploadPicture(this.#io.groupId(), file);
			if (isWanted()) this.#io.addAddress(address);
		} catch (e) {
			console.error('[chat] picture not added:', e instanceof Error ? e.message : e);
			if (isWanted()) this.problem = e instanceof PictureTooLarge ? 'too-large' : 'failed';
		} finally {
			this.remove(id);
			URL.revokeObjectURL(preview);
		}
	}
}
