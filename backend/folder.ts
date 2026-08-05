import * as fs from "@std/fs";
import * as path from "@std/path";
import { FolderSchema, FolderStoreSchema } from "./zod.ts";
import type { AssignTabFolderData, CreateFolderData, Folder, FolderStore, MoveFolderData, RenameFolderData } from "./zod.ts";
import { dataDir } from "./util.ts";
import { getAllTabs, getConfigJSONPath, getTab, updateConfigJSON } from "./tab.ts";

export const folderStorePath = path.join(dataDir, "folders.json");

let folderQueue: Promise<void> = Promise.resolve();

function withFolderLock<T>(callback: () => Promise<T>): Promise<T> {
    const result = folderQueue.then(callback, callback);
    folderQueue = result.then(() => undefined, () => undefined);
    return result;
}

function validateFolderGraph(folders: Folder[]): void {
    const byId = new Map<string, Folder>();
    const siblingNames = new Set<string>();

    for (const folder of folders) {
        if (byId.has(folder.id)) {
            throw new Error(`Duplicate folder ID: ${folder.id}`);
        }
        byId.set(folder.id, folder);

        const siblingKey = `${folder.parentId ?? "root"}\u0000${folder.name.toLocaleLowerCase()}`;
        if (siblingNames.has(siblingKey)) {
            throw new Error(`Duplicate folder name among siblings: ${folder.name}`);
        }
        siblingNames.add(siblingKey);
    }

    for (const folder of folders) {
        if (folder.parentId === folder.id) {
            throw new Error("A folder cannot be its own parent");
        }
        if (folder.parentId !== null && !byId.has(folder.parentId)) {
            throw new Error(`Parent folder not found: ${folder.parentId}`);
        }
    }

    const visited = new Set<string>();
    const visiting = new Set<string>();

    function visit(id: string): void {
        if (visited.has(id)) return;
        if (visiting.has(id)) {
            throw new Error("Folder hierarchy contains a cycle");
        }

        visiting.add(id);
        const parentId = byId.get(id)?.parentId;
        if (parentId !== null && parentId !== undefined) {
            visit(parentId);
        }
        visiting.delete(id);
        visited.add(id);
    }

    for (const folder of folders) {
        visit(folder.id);
    }
}

async function readFolderStoreUnsafe(): Promise<FolderStore> {
    if (!await fs.exists(folderStorePath)) {
        return { version: 1, folders: [] };
    }

    const raw = await Deno.readTextFile(folderStorePath);
    const store = FolderStoreSchema.parse(JSON.parse(raw));
    validateFolderGraph(store.folders);
    return store;
}

async function writeFolderStoreUnsafe(store: FolderStore): Promise<void> {
    const parsed = FolderStoreSchema.parse(store);
    validateFolderGraph(parsed.folders);

    const tempPath = `${folderStorePath}.${crypto.randomUUID()}.tmp`;
    await Deno.writeTextFile(tempPath, `${JSON.stringify(parsed, null, 2)}\n`);
    try {
        await Deno.rename(tempPath, folderStorePath);
    } catch (error) {
        await Deno.remove(tempPath).catch(() => undefined);
        throw error;
    }
}

function requireFolder(folders: Folder[], id: string): Folder {
    const folder = folders.find((candidate) => candidate.id === id);
    if (!folder) {
        throw new Error(`Folder not found: ${id}`);
    }
    return folder;
}

function assertUniqueSiblingName(folders: Folder[], name: string, parentId: string | null, excludedId?: string): void {
    const normalizedName = name.toLocaleLowerCase();
    const duplicate = folders.some((folder) =>
        folder.id !== excludedId &&
        folder.parentId === parentId &&
        folder.name.toLocaleLowerCase() === normalizedName
    );
    if (duplicate) {
        throw new Error(`A folder named "${name}" already exists at this level`);
    }
}

export async function migrateFolders(): Promise<void> {
    await withFolderLock(async () => {
        const storeExists = await fs.exists(folderStorePath);
        const store = await readFolderStoreUnsafe();
        const folderIds = new Set(store.folders.map((folder) => folder.id));
        const tabs = await getAllTabs();

        for (const tab of tabs) {
            if (tab.folderId !== null && !folderIds.has(tab.folderId)) {
                throw new Error(`Tab ${tab.id} references missing folder ${tab.folderId}`);
            }

            const raw = JSON.parse(await Deno.readTextFile(getConfigJSONPath(tab.id)));
            if (raw?.tab?.folderId === undefined) {
                await updateConfigJSON(tab.id, async (config) => {
                    config.tab.folderId = null;
                });
            }
        }

        if (!storeExists) {
            await writeFolderStoreUnsafe(store);
        }
    });
}

export async function getFolders(): Promise<Folder[]> {
    return await withFolderLock(async () => {
        const store = await readFolderStoreUnsafe();
        return store.folders;
    });
}

export async function createFolder(data: CreateFolderData): Promise<Folder> {
    return await withFolderLock(async () => {
        const store = await readFolderStoreUnsafe();
        if (data.parentId !== null && !store.folders.some((folder) => folder.id === data.parentId)) {
            throw new Error(`Parent folder not found: ${data.parentId}`);
        }
        assertUniqueSiblingName(store.folders, data.name, data.parentId);

        const folder = FolderSchema.parse({
            id: crypto.randomUUID(),
            name: data.name,
            parentId: data.parentId,
        });
        store.folders.push(folder);
        await writeFolderStoreUnsafe(store);
        return folder;
    });
}

export async function renameFolder(id: string, data: RenameFolderData): Promise<Folder> {
    return await withFolderLock(async () => {
        const store = await readFolderStoreUnsafe();
        const folder = requireFolder(store.folders, id);
        assertUniqueSiblingName(store.folders, data.name, folder.parentId, folder.id);
        folder.name = data.name;
        await writeFolderStoreUnsafe(store);
        return folder;
    });
}

export async function moveFolder(id: string, data: MoveFolderData): Promise<Folder> {
    return await withFolderLock(async () => {
        const store = await readFolderStoreUnsafe();
        const folder = requireFolder(store.folders, id);
        if (data.parentId !== null && !store.folders.some((candidate) => candidate.id === data.parentId)) {
            throw new Error(`Parent folder not found: ${data.parentId}`);
        }
        assertUniqueSiblingName(store.folders, folder.name, data.parentId, folder.id);

        const previousParentId = folder.parentId;
        folder.parentId = data.parentId;
        try {
            validateFolderGraph(store.folders);
        } catch (error) {
            folder.parentId = previousParentId;
            throw error;
        }

        await writeFolderStoreUnsafe(store);
        return folder;
    });
}

export async function deleteFolder(id: string): Promise<void> {
    await withFolderLock(async () => {
        const store = await readFolderStoreUnsafe();
        requireFolder(store.folders, id);

        if (store.folders.some((folder) => folder.parentId === id)) {
            throw new Error("Cannot delete a folder that contains subfolders");
        }

        const tabs = await getAllTabs();
        if (tabs.some((tab) => tab.folderId === id)) {
            throw new Error("Cannot delete a folder that contains tabs");
        }

        store.folders = store.folders.filter((folder) => folder.id !== id);
        await writeFolderStoreUnsafe(store);
    });
}

export async function assignTabFolder(tabId: string, data: AssignTabFolderData): Promise<void> {
    await withFolderLock(async () => {
        const store = await readFolderStoreUnsafe();
        if (data.folderId !== null) {
            requireFolder(store.folders, data.folderId);
        }

        await getTab(tabId);
        await updateConfigJSON(tabId, async (config) => {
            config.tab.folderId = data.folderId;
        });
    });
}
