import { reactive } from "vue";
import { baseURL, checkFetch } from "./app.ts";

export const TAB_DRAG_MIME = "application/x-its-mytabs-tabs";

export interface LibraryFolder {
    id: string;
    name: string;
    parentId: string | null;
}

export interface LibraryTab {
    id: string;
    title: string;
    artist: string;
    filename: string;
    originalFilename: string;
    createdAt: string;
    public: boolean;
    fav: boolean;
    folderId: string | null;
}

export interface LibraryFolderNode extends LibraryFolder {
    folders: LibraryFolderNode[];
    tabs: LibraryTab[];
}

export const libraryState = reactive({
    folders: [] as LibraryFolder[],
    tabs: [] as LibraryTab[],
    ready: false,
});

let pendingLoad: Promise<void> | null = null;

export async function loadLibrary(force = false): Promise<void> {
    if (pendingLoad && !force) {
        return await pendingLoad;
    }
    if (pendingLoad) {
        await pendingLoad;
    }

    const request = (async () => {
        const response = await fetch(baseURL + "/api/library", { credentials: "include" });
        await checkFetch(response);
        const data = await response.json();
        libraryState.folders = data.folders;
        libraryState.tabs = data.tabs;
        libraryState.ready = true;
    })();

    pendingLoad = request;
    try {
        await request;
    } finally {
        if (pendingLoad === request) {
            pendingLoad = null;
        }
    }
}

export function buildLibraryTree(): { folders: LibraryFolderNode[]; tabs: LibraryTab[] } {
    const nodes = new Map<string, LibraryFolderNode>();
    for (const folder of libraryState.folders) {
        nodes.set(folder.id, { ...folder, folders: [], tabs: [] });
    }

    const rootFolders: LibraryFolderNode[] = [];
    for (const node of nodes.values()) {
        const parent = node.parentId === null ? undefined : nodes.get(node.parentId);
        if (parent) {
            parent.folders.push(node);
        } else {
            rootFolders.push(node);
        }
    }

    const rootTabs: LibraryTab[] = [];
    for (const tab of libraryState.tabs) {
        const folder = tab.folderId === null ? undefined : nodes.get(tab.folderId);
        if (folder) {
            folder.tabs.push(tab);
        } else {
            rootTabs.push(tab);
        }
    }

    const sortNode = (node: LibraryFolderNode): void => {
        node.folders.sort((a, b) => a.name.localeCompare(b.name));
        node.tabs.sort((a, b) => a.title.localeCompare(b.title));
        node.folders.forEach(sortNode);
    };
    rootFolders.sort((a, b) => a.name.localeCompare(b.name));
    rootTabs.sort((a, b) => a.title.localeCompare(b.title));
    rootFolders.forEach(sortNode);

    return { folders: rootFolders, tabs: rootTabs };
}
