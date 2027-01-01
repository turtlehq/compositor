import { getContext, setContext } from 'svelte';
import { getViewport, onViewportResize, onWindowKeyDown } from '#platform';

const SIDEBAR_CTX = Symbol('ui-sidebar');

/** What the parts of a sidebar share. `props` has getters for the Provider's props. */
export class SidebarState {
	openMobile = $state(false);
	/** Set by Sidebar.Root, for Sidebar.Inset beside it. */
	variant = $state('sidebar');
	side = $state('left');
	#viewport = $state(0);

	constructor(props) {
		this.props = props;
		this.#viewport = getViewport().width;
	}

	get open() {
		return this.props.open;
	}
	get state() {
		return this.open ? 'expanded' : 'collapsed';
	}
	/** Too narrow for a sidebar beside the page: it slides in over it instead. */
	get isMobile() {
		return this.#viewport < this.props.mobileBelow;
	}

	setOpen = (open) => this.props.setOpen(open);
	setWidth = (next) => this.props.setWidth?.(next);
	setOpenMobile = (open) => {
		this.openMobile = open;
	};
	toggle = () => {
		if (this.isMobile) this.openMobile = !this.openMobile;
		else this.setOpen(!this.open);
	};

	/** Follow the window's width and the shortcut. Returns a function that stops it. */
	listen() {
		const read = () => {
			this.#viewport = getViewport().width;
			if (!this.isMobile) this.openMobile = false;
		};
		read();
		const stopResize = onViewportResize(read);
		const stopKeys = onWindowKeyDown((event) => {
			const { shortcut } = this.props;
			if (!shortcut || event.defaultPrevented || !(event.metaKey || event.ctrlKey)) return;
			if (event.key.toLowerCase() !== shortcut) return;
			event.preventDefault();
			this.toggle();
		});
		return () => {
			stopResize();
			stopKeys();
		};
	}
}

export const setSidebar = (state) => setContext(SIDEBAR_CTX, state);

/**
 * The sidebar around this component: `open`, `isMobile`, `toggle()`, `setOpenMobile(false)`.
 * Keep the object whole: `const { open } = useSidebar()` would not follow changes.
 */
export function useSidebar() {
	const sidebar = getContext(SIDEBAR_CTX);
	if (!sidebar) throw new Error('useSidebar and the Sidebar parts must be used inside Sidebar.Provider');
	return sidebar;
}

const ITEM_CTX = Symbol('ui-sidebar-item');
export const setMenuItem = (item) => setContext(ITEM_CTX, item);
export const getMenuItem = () => getContext(ITEM_CTX);
