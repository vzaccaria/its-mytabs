import * as z from "zod";

export const SignUpSchema = z.object({
    email: z.email(),
    name: z.string().min(1),
    password: z.string().min(8),
});
export type SignUpData = z.infer<typeof SignUpSchema>;

const title = z.string().min(1);
const artist = z.string().min(0);
const isPublic = z.boolean();
const isFav = z.boolean();

export const FolderIdSchema = z.uuid();

export const TabInfoSchema = z.object({
    id: z.string().default("-1"),
    title: title.default("Unknown"),
    artist: artist.default(""),
    filename: z.string().default("tab.gp"),
    originalFilename: z.string().default("Unknown"),
    createdAt: z.iso.datetime().default(() => new Date().toISOString()),
    public: isPublic.default(false),
    fav: isFav.default(false),
    folderId: FolderIdSchema.nullable().default(null),
});
export type TabInfo = z.infer<typeof TabInfoSchema>;

export const UpdateTabInfoSchema = z.object({
    title,
    artist,
    public: isPublic,
});
export type UpdateTabInfo = z.infer<typeof UpdateTabInfoSchema>;

export const UpdateTabFavSchema = z.object({
    fav: isFav,
});
export type UpdateTabFav = z.infer<typeof UpdateTabFavSchema>;

const folderName = z.string().trim().min(1).max(100);

export const FolderSchema = z.object({
    id: FolderIdSchema,
    name: folderName,
    parentId: FolderIdSchema.nullable().default(null),
});
export type Folder = z.infer<typeof FolderSchema>;

export const FolderStoreSchema = z.object({
    version: z.literal(1),
    folders: z.array(FolderSchema).default([]),
});
export type FolderStore = z.infer<typeof FolderStoreSchema>;

export const CreateFolderSchema = z.object({
    name: folderName,
    parentId: FolderIdSchema.nullable().default(null),
});
export type CreateFolderData = z.infer<typeof CreateFolderSchema>;

export const RenameFolderSchema = z.object({
    name: folderName,
});
export type RenameFolderData = z.infer<typeof RenameFolderSchema>;

export const MoveFolderSchema = z.object({
    parentId: FolderIdSchema.nullable(),
});
export type MoveFolderData = z.infer<typeof MoveFolderSchema>;

export const AssignTabFolderSchema = z.object({
    folderId: FolderIdSchema.nullable(),
});
export type AssignTabFolderData = z.infer<typeof AssignTabFolderSchema>;

export const UpdateTabTitleSchema = z.object({
    title,
});
export type UpdateTabTitle = z.infer<typeof UpdateTabTitleSchema>;

const videoID = z.string().min(1);
const syncMethod = z.enum(["simple", "advanced"]);
const simpleSync = z.number();
const advancedSync = z.string();

export const YoutubeSchema = z.object({
    videoID,
    syncMethod: syncMethod.default("simple"),
    simpleSync: simpleSync.default(0),
    advancedSync: advancedSync.default(""),
});
export type Youtube = z.infer<typeof YoutubeSchema>;

export const YoutubeAddDataSchema = z.object({
    videoID,
});
export type YoutubeData = z.infer<typeof YoutubeAddDataSchema>;

export const SyncRequestSchema = z.object({
    syncMethod,
    simpleSync,
    advancedSync,
});
export type SyncRequest = z.infer<typeof SyncRequestSchema>;

export const AudioDataSchema = z.object({
    filename: z.string().min(1),
    syncMethod: syncMethod.default("simple"),
    simpleSync: simpleSync.default(0),
    advancedSync: advancedSync.default(""),
});

export type AudioData = z.infer<typeof AudioDataSchema>;

export const ConfigJSONSchema = z.object({
    tab: TabInfoSchema,
    audio: z.array(AudioDataSchema).default([]),
    youtube: z.array(YoutubeSchema).default([]),
});
export type ConfigJSON = z.infer<typeof ConfigJSONSchema>;
