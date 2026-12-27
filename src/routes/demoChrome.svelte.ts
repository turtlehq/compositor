export type CommandPaletteMode = 'commands' | 'themes';

class DemoChromeState {
	commandPaletteOpen = $state(false);
	commandPaletteMode = $state<CommandPaletteMode>('commands');
	paletteQuery = $state('');

	openCommandPalette() {
		this.commandPaletteMode = 'commands';
		this.paletteQuery = '';
		this.commandPaletteOpen = true;
	}

	openThemePalette() {
		this.commandPaletteMode = 'themes';
		this.paletteQuery = '';
		this.commandPaletteOpen = true;
	}

	closeCommandPalette() {
		this.commandPaletteOpen = false;
		this.commandPaletteMode = 'commands';
		this.paletteQuery = '';
	}

	toggleCommandPalette() {
		if (this.commandPaletteOpen && this.commandPaletteMode === 'commands') {
			this.closeCommandPalette();
			return;
		}
		this.openCommandPalette();
	}

	toggleThemePalette() {
		if (this.commandPaletteOpen && this.commandPaletteMode === 'themes') {
			this.closeCommandPalette();
			return;
		}
		this.openThemePalette();
	}
}

export const demoChrome = new DemoChromeState();
