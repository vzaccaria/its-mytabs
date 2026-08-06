<script>
import { defineComponent } from "vue";
import { baseURL, checkFetch, generalError, successMessage } from "../app.js";
import { supportedAudioFormatCommaString, supportedAudioFormatList, supportedFormatCommaString, supportedFormatList } from "../../../backend/common.js";
import SyncOptions from "../components/SyncOptions.vue";
import FileDropSurface from "../components/FileDropSurface.vue";
import { loadLibrary } from "../library.ts";

const alphaTab = await import("@coderline/alphatab");
const configPages = new Set(["info", "audio", "tab-file"]);

export default defineComponent({
    components: { FileDropSurface, SyncOptions },
    data() {
        return {
            tabID: -1,
            tab: {},
            page: "info",
            youtubeURL: "",
            youtubeList: [],
            audioList: [],
            supportedFormatCommaString,
            supportedFormatList,
            supportedAudioFormatCommaString,
            supportedAudioFormatList,
            filePath: "",
            tabFiles: [],
            audioFiles: [],
            isLoading: true,
            isUploading: false,
            showOpenButtons: false,
            pendingRemoval: null,
            isRemoving: false,
        };
    },
    async mounted() {
        this.tabID = this.$route.params.id;
        this.page = this.$route.path.split("/").pop();

        try {
            await this.load();
        } catch (error) {
            generalError(error);
        }
    },
    methods: {
        async load() {
            this.isLoading = true;
            try {
                const res = await fetch(baseURL + `/api/tab/${this.tabID}`, {
                    credentials: "include",
                });
                await checkFetch(res);
                const data = await res.json();
                this.tab = data.tab;
                this.youtubeList = data.youtubeList;
                this.audioList = data.audioList;
                this.filePath = data.filePath;
                this.showOpenButtons = data.showOpenButtons;
            } finally {
                this.isLoading = false;
            }
        },

        handleTabShow(event) {
            const panel = event.detail?.name;
            if (!configPages.has(panel) || panel === this.page) return;
            this.page = panel;
            this.$router.push(`/tab/${this.tab.id}/edit/${panel}`);
        },

        fileError(message) {
            generalError(new Error(message));
        },

        async submitInfo() {
            try {
                const res = await fetch(baseURL + `/api/tab/${this.tabID}`, {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        title: this.tab.title,
                        artist: this.tab.artist,
                        public: this.tab.public,
                    }),
                });
                await checkFetch(res);
                await loadLibrary(true);
                successMessage("Tab info updated successfully");
            } catch (error) {
                generalError(error);
            }
        },

        async addYoutube() {
            try {
                const url = new URL(this.youtubeURL);
                if (url.hostname !== "www.youtube.com" && url.hostname !== "music.youtube.com") {
                    throw new Error("Invalid YouTube URL");
                }
                const videoID = url.searchParams.get("v");
                if (!videoID) throw new Error("Invalid YouTube URL, no ?v= parameter");

                const res = await fetch(baseURL + `/api/tab/${this.tab.id}/youtube`, {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({ videoID }),
                });
                await checkFetch(res);
                this.youtubeURL = "";
                await this.load();
                successMessage("YouTube video added");
            } catch (error) {
                generalError(error);
            }
        },

        async saveYoutube(video) {
            try {
                const res = await fetch(baseURL + `/api/tab/${this.tab.id}/youtube/${video.videoID}`, {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        syncMethod: video.syncMethod,
                        simpleSync: video.simpleSync,
                        advancedSync: video.advancedSync,
                    }),
                });
                await checkFetch(res);
                successMessage("YouTube video updated successfully");
            } catch (error) {
                generalError(error);
            }
        },

        async removeYoutube(video) {
            const res = await fetch(baseURL + `/api/tab/${this.tab.id}/youtube/${video.videoID}`, {
                method: "DELETE",
                credentials: "include",
            });
            await checkFetch(res);
            await this.load();
            successMessage("YouTube video removed successfully");
        },

        async uploadTab() {
            if (this.tabFiles.length === 0) {
                generalError(new Error("Please select a file to upload"));
                return;
            }

            this.isUploading = true;
            try {
                const file = this.tabFiles[0];
                const bytes = new Uint8Array(await file.arrayBuffer());
                alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, new alphaTab.Settings());

                const formData = new FormData();
                formData.append("file", file);
                const response = await fetch(baseURL + `/api/tab/${this.tabID}/replace`, {
                    method: "POST",
                    credentials: "include",
                    body: formData,
                });
                await checkFetch(response);
                this.tabFiles = [];
                successMessage("Tab file uploaded and replaced successfully");
                await this.$router.push(`/tab/${this.tabID}`);
            } catch (error) {
                generalError(error);
            } finally {
                this.isUploading = false;
            }
        },

        async uploadAudio() {
            if (this.audioFiles.length === 0) {
                generalError(new Error("Please select an audio file to upload"));
                return;
            }

            this.isUploading = true;
            try {
                const file = this.audioFiles[0];
                const formData = new FormData();
                formData.append("file", file);
                const response = await fetch(baseURL + `/api/tab/${this.tabID}/audio`, {
                    method: "POST",
                    credentials: "include",
                    body: formData,
                });
                await checkFetch(response);
                this.audioFiles = [];
                await this.load();
                successMessage("Audio uploaded successfully");
            } catch (error) {
                generalError(error);
            } finally {
                this.isUploading = false;
            }
        },

        async saveAudio(audio) {
            try {
                const encoded = encodeURIComponent(audio.filename);
                const res = await fetch(baseURL + `/api/tab/${this.tab.id}/audio/${encoded}`, {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        syncMethod: audio.syncMethod,
                        simpleSync: audio.simpleSync,
                        advancedSync: audio.advancedSync,
                    }),
                });
                await checkFetch(res);
                successMessage("Audio synchronization updated");
            } catch (error) {
                generalError(error);
            }
        },

        async removeAudio(audio) {
            const encoded = encodeURIComponent(audio.filename);
            const res = await fetch(baseURL + `/api/tab/${this.tab.id}/audio/${encoded}`, {
                method: "DELETE",
                credentials: "include",
            });
            await checkFetch(res);
            await this.load();
            successMessage("Audio file removed successfully");
        },

        requestRemoval(kind, item) {
            this.pendingRemoval = { kind, item };
        },

        closeRemovalDialog(event) {
            if (this.isRemoving) {
                event?.preventDefault();
                return;
            }
            this.pendingRemoval = null;
        },

        async confirmRemoval() {
            const pending = this.pendingRemoval;
            if (!pending || this.isRemoving) return;
            this.isRemoving = true;
            try {
                if (pending.kind === "youtube") await this.removeYoutube(pending.item);
                else await this.removeAudio(pending.item);
                this.pendingRemoval = null;
            } catch (error) {
                generalError(error);
            } finally {
                this.isRemoving = false;
            }
        },

        getAudioURL(tabID, filename) {
            return baseURL + `/api/tab/${tabID}/audio/${encodeURIComponent(filename)}`;
        },

        async openFolder() {
            try {
                const res = await fetch(baseURL + `/api/tab/${this.tabID}/open-folder`, {
                    method: "POST",
                    credentials: "include",
                });
                await checkFetch(res);
                successMessage("Opened folder in file manager");
            } catch (error) {
                generalError(error);
            }
        },

        async openExternal() {
            try {
                const res = await fetch(baseURL + `/api/tab/${this.tabID}/open-external`, {
                    method: "POST",
                    credentials: "include",
                });
                await checkFetch(res);
                successMessage("Opened with external application");
            } catch (error) {
                generalError(error);
            }
        },
    },
});
</script>

<template>
    <div v-if="isLoading" class="config-loading" role="status">
        <wa-spinner></wa-spinner>
        Loading tab configuration…
    </div>

    <section v-else class="config-page" aria-labelledby="config-title">
        <header class="config-header">
            <div>
                <p class="eyebrow">Editing</p>
                <h1 id="config-title">{{ tab.artist ? `${tab.artist} — ` : "" }}{{ tab.title }}</h1>
            </div>
            <div class="header-actions">
                <router-link v-slot="{ navigate }" :to="`/tab/${tab.id}`" custom>
                    <wa-button variant="brand" appearance="filled" @click="navigate">
                        <wa-icon name="arrow-left"></wa-icon>
                        Back to Tab
                    </wa-button>
                </router-link>
                <wa-button v-if="showOpenButtons" appearance="outlined" @click="openFolder">
                    <wa-icon name="folder-open"></wa-icon>
                    Open Folder
                </wa-button>
                <wa-button v-if="showOpenButtons" appearance="outlined" @click="openExternal">
                    <wa-icon name="file-pen"></wa-icon>
                    Edit Externally
                </wa-button>
            </div>
        </header>

        <wa-tab-group class="config-tabs" :active="page" @wa-tab-show="handleTabShow">
            <wa-tab panel="info">
                <wa-icon name="circle-info"></wa-icon>
                Info
            </wa-tab>
            <wa-tab panel="audio">
                <wa-icon name="headphones"></wa-icon>
                YouTube & Audio
            </wa-tab>
            <wa-tab panel="tab-file">
                <wa-icon name="file-lines"></wa-icon>
                Tab File
            </wa-tab>

            <wa-tab-panel name="info">
                <wa-card class="panel-card">
                    <h2 slot="header">Tab information</h2>
                    <form class="config-form" @submit.prevent="submitInfo">
                        <wa-input
                            label="Name"
                            required
                            :value="tab.title"
                            @input="tab.title = $event.target.value"
                        ></wa-input>
                        <wa-input
                            label="Artist"
                            :value="tab.artist"
                            @input="tab.artist = $event.target.value"
                        ></wa-input>
                        <wa-switch :checked="tab.public" @change="tab.public = $event.target.checked">
                            Share this tab publicly
                        </wa-switch>
                        <wa-button type="submit" variant="brand" appearance="filled">
                            <wa-icon name="floppy-disk"></wa-icon>
                            Save information
                        </wa-button>
                    </form>
                </wa-card>
            </wa-tab-panel>

            <wa-tab-panel name="audio">
                <div class="panel-stack">
                    <wa-callout variant="brand" appearance="plain" size="s">
                        <wa-icon slot="icon" name="circle-info"></wa-icon>
                        YouTube embeds may reject private IP addresses such as 127.0.0.1. Use localhost or a public hostname.
                    </wa-callout>

                    <wa-card class="panel-card">
                        <h2 slot="header">Add a YouTube video</h2>
                        <div class="inline-field">
                            <wa-input
                                type="url"
                                label="YouTube URL"
                                placeholder="https://www.youtube.com/watch?v=…"
                                :value="youtubeURL"
                                @input="youtubeURL = $event.target.value"
                                @keydown.enter.prevent="addYoutube"
                            ></wa-input>
                            <wa-button variant="brand" appearance="filled" :disabled="!youtubeURL" @click="addYoutube">
                                <wa-icon name="plus"></wa-icon>
                                Add
                            </wa-button>
                        </div>
                    </wa-card>

                    <wa-card v-for="video in youtubeList" :key="video.videoID" class="media-card">
                        <h3 slot="header">
                            YouTube
                            <a :href="`https://www.youtube.com/watch?v=${video.videoID}`" target="_blank" rel="noopener">{{ video.videoID }}</a>
                        </h3>
                        <div class="media-layout">
                            <iframe
                                :src="`https://www.youtube.com/embed/${video.videoID}`"
                                title="YouTube video player"
                                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                                allowfullscreen
                            ></iframe>
                            <SyncOptions
                                :syncMethod="video.syncMethod"
                                :simpleSync="video.simpleSync"
                                :advancedSync="video.advancedSync"
                                @update:syncMethod="video.syncMethod = $event"
                                @update:simpleSync="video.simpleSync = $event"
                                @update:advancedSync="video.advancedSync = $event"
                            />
                        </div>
                        <div slot="footer" class="card-actions">
                            <wa-button variant="danger" appearance="plain" @click="requestRemoval('youtube', video)">
                                <wa-icon name="trash-can"></wa-icon>
                                Remove
                            </wa-button>
                            <wa-button variant="brand" appearance="filled" @click="saveYoutube(video)">
                                <wa-icon name="floppy-disk"></wa-icon>
                                Save sync
                            </wa-button>
                        </div>
                    </wa-card>

                    <wa-divider></wa-divider>

                    <section class="media-section" aria-labelledby="audio-files-title">
                        <h2 id="audio-files-title">Audio files</h2>
                        <wa-card v-for="audio in audioList" :key="audio.filename" class="media-card">
                            <h3 slot="header">{{ audio.filename }}</h3>
                            <div class="media-layout">
                                <div class="native-audio">
                                    <audio :src="getAudioURL(tabID, audio.filename)" controls></audio>
                                    <a :href="getAudioURL(tabID, audio.filename)" target="_blank">Open audio file</a>
                                </div>
                                <SyncOptions
                                    :syncMethod="audio.syncMethod"
                                    :simpleSync="audio.simpleSync"
                                    :advancedSync="audio.advancedSync"
                                    @update:syncMethod="audio.syncMethod = $event"
                                    @update:simpleSync="audio.simpleSync = $event"
                                    @update:advancedSync="audio.advancedSync = $event"
                                />
                            </div>
                            <div slot="footer" class="card-actions">
                                <wa-button variant="danger" appearance="plain" @click="requestRemoval('audio', audio)">
                                    <wa-icon name="trash-can"></wa-icon>
                                    Remove
                                </wa-button>
                                <wa-button variant="brand" appearance="filled" @click="saveAudio(audio)">
                                    <wa-icon name="floppy-disk"></wa-icon>
                                    Save sync
                                </wa-button>
                            </div>
                        </wa-card>

                        <FileDropSurface
                            v-model:files="audioFiles"
                            :accept="supportedAudioFormatList"
                            :max-files="1"
                            :max-size-mb="100"
                            :disabled="isUploading"
                            title="Drop your audio file here"
                            :description="`Supports ${supportedAudioFormatCommaString}. FLAC is converted to OGG.`"
                            @error="fileError"
                        />
                        <wa-button
                            class="wide-action"
                            variant="brand"
                            appearance="filled"
                            :loading="isUploading"
                            :disabled="isUploading || audioFiles.length === 0"
                            @click="uploadAudio"
                        >
                            <wa-icon name="cloud-arrow-up"></wa-icon>
                            Upload audio
                        </wa-button>
                    </section>
                </div>
            </wa-tab-panel>

            <wa-tab-panel name="tab-file">
                <div class="panel-stack">
                    <wa-card class="panel-card">
                        <h2 slot="header">Edit directly</h2>
                        <p>If you can access the server filesystem, edit or replace the score at:</p>
                        <code class="file-path">{{ filePath }}</code>
                        <div v-if="showOpenButtons" class="card-actions">
                            <wa-button appearance="outlined" @click="openFolder">
                                <wa-icon name="folder-open"></wa-icon>
                                Open Folder
                            </wa-button>
                            <wa-button appearance="outlined" @click="openExternal">
                                <wa-icon name="file-pen"></wa-icon>
                                Edit Externally
                            </wa-button>
                        </div>
                    </wa-card>

                    <wa-card class="panel-card">
                        <h2 slot="header">Upload and replace</h2>
                        <FileDropSurface
                            v-model:files="tabFiles"
                            :accept="supportedFormatList"
                            :max-files="1"
                            :max-size-mb="500"
                            :disabled="isUploading"
                            title="Drop your replacement tab here"
                            :description="`Supports ${supportedFormatCommaString}`"
                            @error="fileError"
                        />
                        <wa-button
                            class="wide-action"
                            variant="brand"
                            appearance="filled"
                            :loading="isUploading"
                            :disabled="isUploading || tabFiles.length === 0"
                            @click="uploadTab"
                        >
                            <wa-icon name="arrows-rotate"></wa-icon>
                            Replace tab file
                        </wa-button>
                    </wa-card>
                </div>
            </wa-tab-panel>
        </wa-tab-group>
    </section>

    <wa-dialog
        v-if="pendingRemoval"
        :label="pendingRemoval.kind === 'youtube' ? 'Remove YouTube video?' : 'Remove audio file?'"
        open
        @wa-hide="closeRemovalDialog"
    >
        <p>
            {{ pendingRemoval.kind === "youtube" ? `Remove YouTube video ${pendingRemoval.item.videoID}?` : `Remove audio file “${pendingRemoval.item.filename}”?` }}
        </p>
        <div slot="footer" class="card-actions">
            <wa-button appearance="plain" :disabled="isRemoving" @click="closeRemovalDialog">Cancel</wa-button>
            <wa-button variant="danger" appearance="filled" :loading="isRemoving" :disabled="isRemoving" @click="confirmRemoval">
                <wa-icon v-if="!isRemoving" name="trash-can"></wa-icon>
                {{ isRemoving ? "Removing…" : "Remove" }}
            </wa-button>
        </div>
    </wa-dialog>
</template>

<style scoped>
.config-loading {
    display: flex;
    min-height: 16rem;
    align-items: center;
    justify-content: center;
    gap: var(--wa-space-s);
    color: var(--wa-color-text-quiet);
}

.config-page {
    width: min(100%, 1080px);
    margin-inline: auto;
    padding: var(--wa-space-xl);
}

.config-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--wa-space-l);
    margin-block-end: var(--wa-space-l);
}

.eyebrow,
.config-header h1 {
    margin: 0;
}

.eyebrow {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.config-header h1 {
    margin-block-start: var(--wa-space-3xs);
    font-size: var(--wa-font-size-xl);
}

.header-actions,
.card-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
}

.config-tabs::part(body) {
    padding-block-start: var(--wa-space-l);
}

.panel-stack,
.media-section {
    display: grid;
    gap: var(--wa-space-l);
}

.panel-card h2,
.media-card h3,
.media-section > h2 {
    margin: 0;
}

.panel-card h2,
.media-section > h2 {
    font-size: var(--wa-font-size-l);
}

.media-card h3 {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--wa-space-xs);
    font-size: var(--wa-font-size-m);
}

.config-form {
    display: grid;
    gap: var(--wa-space-m);
}

.config-form > wa-button {
    justify-self: start;
}

.inline-field {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: end;
    gap: var(--wa-space-xs);
}

.media-layout {
    display: grid;
    grid-template-columns: minmax(280px, 0.85fr) minmax(320px, 1.15fr);
    align-items: start;
    gap: var(--wa-space-l);
}

.media-layout iframe {
    width: 100%;
    border: 0;
    aspect-ratio: 16 / 9;
}

.native-audio {
    display: grid;
    gap: var(--wa-space-xs);
}

.native-audio audio {
    width: 100%;
}

.wide-action {
    width: 100%;
    margin-block-start: var(--wa-space-s);
}

.file-path {
    display: block;
    overflow: auto;
    margin-block: var(--wa-space-s);
    padding: var(--wa-space-s);
    border-radius: var(--wa-border-radius-m);
    background: var(--wa-color-surface-lowered);
    font-family: var(--wa-font-family-code);
    white-space: nowrap;
}

@media (max-width: 800px) {
    .config-page {
        padding: var(--wa-space-m);
    }

    .config-header,
    .media-layout {
        grid-template-columns: 1fr;
        align-items: stretch;
    }

    .config-header {
        flex-direction: column;
    }

    .header-actions,
    .card-actions {
        justify-content: flex-start;
    }

    .inline-field {
        grid-template-columns: 1fr;
    }
}
</style>
