import type { VectorClock } from './types';

export class VectorClockService {
	private static deviceId: string;

	static initialize(deviceId: string): void {
		this.deviceId = deviceId;
	}

	static getDeviceId(): string {
		if (!this.deviceId) {
			throw new Error('VectorClockService not initialized');
		}
		return this.deviceId;
	}

	static create(initial?: Partial<VectorClock>): VectorClock {
		const clock: VectorClock = {
			[this.getDeviceId()]: 1
		};
		
		if (initial) {
			for (const [device, time] of Object.entries(initial)) {
				if (time !== undefined) {
					clock[device] = time;
				}
			}
		}
		
		return clock;
	}

	static increment(clock: VectorClock): VectorClock {
		const deviceId = this.getDeviceId();
		return {
			...clock,
			[deviceId]: (clock[deviceId] || 0) + 1
		};
	}

	static compare(clock1: VectorClock, clock2: VectorClock): 'before' | 'after' | 'concurrent' | 'equal' {
		const devices = new Set([...Object.keys(clock1), ...Object.keys(clock2)]);
		let clock1Before = false;
		let clock2Before = false;
		let equal = true;

		for (const device of devices) {
			const time1 = clock1[device] || 0;
			const time2 = clock2[device] || 0;

			if (time1 < time2) clock1Before = true;
			if (time1 > time2) clock2Before = true;
			if (time1 !== time2) equal = false;
		}

		if (equal) return 'equal';
		if (clock1Before && !clock2Before) return 'before';
		if (clock2Before && !clock1Before) return 'after';
		return 'concurrent';
	}

	static merge(clock1: VectorClock, clock2: VectorClock): VectorClock {
		const devices = new Set([...Object.keys(clock1), ...Object.keys(clock2)]);
		const merged: VectorClock = {};

		for (const device of devices) {
			merged[device] = Math.max(clock1[device] || 0, clock2[device] || 0);
		}

		return merged;
	}

	static getMaxDeviceId(clock: VectorClock): string | null {
		let maxTime = -1;
		let maxDevice = null;

		for (const [device, time] of Object.entries(clock)) {
			if (time > maxTime) {
				maxTime = time;
				maxDevice = device;
			}
		}

		return maxDevice;
	}

	static toString(clock: VectorClock): string {
		return JSON.stringify(clock);
	}

	static fromString(clockString: string): VectorClock {
		try {
			return JSON.parse(clockString);
		} catch (error) {
			throw new Error('Invalid vector clock string');
		}
	}

	static validate(clock: VectorClock): boolean {
		if (!clock || typeof clock !== 'object') return false;
		
		for (const [device, time] of Object.entries(clock)) {
			if (typeof device !== 'string' || typeof time !== 'number' || time < 0) {
				return false;
			}
		}
		
		return true;
	}
}
