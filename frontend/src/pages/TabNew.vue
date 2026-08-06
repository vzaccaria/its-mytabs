<script>
import { defineComponent } from "vue";
import { baseURL, checkFetch, generalError, successMessage } from "../app.js";
import { supportedFormatCommaString, supportedFormatList } from "../../../backend/common.js";
import { loadLibrary } from "../library.ts";
import FileDropSurface from "../components/FileDropSurface.vue";

const alphaTab = await import("@coderline/alphatab");

export default defineComponent({
    components: { FileDropSurface },
    data() {
        return {
            files: [],
            supportedFormatCommaString,
            supportedFormatList,
            isUploading: false,
        };
    },
    methods: {
        fileError(message) {
            generalError(new Error(message));
        },
        async upload() {
            if (this.files.length === 0) {
                generalError(new Error("Please select at least one file to upload"));
                return;
            }

            this.isUploading = true;
            const uploadPromises = this.files.map(async (file) => {
                try {
                    const bytes = new Uint8Array(await file.arrayBuffer());
                    const score = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, new alphaTab.Settings());
                    const title = score.title?.trim() || file.name.replace(/\.[^.]+$/, "");
                    const artist = score.artist?.trim() || "";

                    const formData = new FormData();
                    formData.append("file", file);
                    formData.append("title", title);
                    formData.append("artist", artist);

                    const res = await fetch(baseURL + "/api/new-tab", {
                        method: "POST",
                        credentials: "include",
                        body: formData,
                    });
                    await checkFetch(res);
                    const responseData = await res.json();
                    successMessage(`Uploaded: ${artist ? `${artist} — ` : ""}${title}`);
                    return responseData.id;
                } catch (error) {
                    generalError(new Error(`${file.name}: ${error instanceof Error ? error.message : String(error)}`));
                    return null;
                }
            });

            try {
                const results = await Promise.all(uploadPromises);
                const firstId = results.find((id) => id !== null);
                this.files = [];
                if (firstId) {
                    await loadLibrary(true);
                    await this.$router.push(`/tab/${firstId}`);
                }
            } finally {
                this.isUploading = false;
            }
        },

        async createEmpty(type) {
            if (this.isUploading) return;
            this.isUploading = true;
            try {
                const res = await fetch(baseURL + `/api/new-tab/template/${type}`, {
                    method: "POST",
                    credentials: "include",
                });
                await checkFetch(res);
                const data = await res.json();
                successMessage(`Created ${type} tab`);
                if (data.id) {
                    await loadLibrary(true);
                    await this.$router.push(`/tab/${data.id}`);
                }
            } catch (error) {
                generalError(error);
            } finally {
                this.isUploading = false;
            }
        },
    },
});
</script>

<template>
    <section class="new-tab-page" aria-labelledby="new-tab-title">
        <header class="page-header">
            <p class="eyebrow">Import</p>
            <h1 id="new-tab-title">Add scores to your library</h1>
            <p>Upload Guitar Pro or MusicXML files, or start from a blank bass or guitar template.</p>
        </header>

        <FileDropSurface
            v-model:files="files"
            :accept="supportedFormatList"
            :multiple="true"
            :max-files="10"
            :max-size-mb="500"
            :disabled="isUploading"
            title="Drop your tabs here"
            :description="`Supports ${supportedFormatCommaString}`"
            @error="fileError"
        />

        <wa-button
            class="upload-button"
            variant="brand"
            appearance="filled"
            size="l"
            :loading="isUploading"
            :disabled="isUploading || files.length === 0"
            @click="upload"
        >
            <wa-icon name="cloud-arrow-up"></wa-icon>
            {{ isUploading ? "Uploading…" : `Upload ${files.length || ""}`.trim() }}
        </wa-button>

        <wa-divider></wa-divider>

        <section class="template-section" aria-labelledby="templates-title">
            <div>
                <h2 id="templates-title">Start blank</h2>
                <p>Create an editable score from a built-in template.</p>
            </div>
            <div class="template-actions">
                <wa-button appearance="outlined" :disabled="isUploading" @click="createEmpty('bass')">
                    <wa-icon name="guitar"></wa-icon>
                    Empty Bass Tab
                </wa-button>
                <wa-button appearance="outlined" :disabled="isUploading" @click="createEmpty('guitar')">
                    <wa-icon name="guitar"></wa-icon>
                    Empty Guitar Tab
                </wa-button>
            </div>
        </section>

        <wa-card class="resources-card">
            <h2 slot="header">
                <wa-icon name="compass"></wa-icon>
                Free resources
            </h2>
            <ul>
                <li><a href="https://www.ultimate-guitar.com/" target="_blank" rel="noopener">Ultimate Guitar</a><span>Guitar Pro tabs</span></li>
                <li><a href="https://www.911tabs.com/" target="_blank" rel="noopener">911Tabs</a><span>Tab search engine</span></li>
                <li>
                    <a href="https://musescore.com/sheetmusic?instrument=72%2C73&recording_type=free-download" target="_blank" rel="noopener">MuseScore</a><span>Free MusicXML downloads</span>
                </li>
                <li><a href="https://gprotab.net/" target="_blank" rel="noopener">GProTab</a><span>Free Guitar Pro tabs</span></li>
            </ul>
        </wa-card>
    </section>
</template>

<style scoped>
.new-tab-page {
    display: grid;
    width: min(100%, 900px);
    margin-inline: auto;
    gap: var(--wa-space-l);
    padding: var(--wa-space-xl);
}

.page-header p,
.page-header h1 {
    margin: 0;
}

.eyebrow {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.page-header h1 {
    margin-block-start: var(--wa-space-3xs);
    font-size: var(--wa-font-size-2xl);
}

.page-header p:last-child {
    margin-block-start: var(--wa-space-xs);
    color: var(--wa-color-text-quiet);
}

.upload-button {
    width: 100%;
}

.template-section {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--wa-space-l);
}

.template-section h2,
.template-section p {
    margin: 0;
}

.template-section p {
    margin-block-start: var(--wa-space-3xs);
    color: var(--wa-color-text-quiet);
}

.template-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
}

.resources-card h2 {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    margin: 0;
    font-size: var(--wa-font-size-l);
}

.resources-card ul {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--wa-space-s) var(--wa-space-l);
    margin: 0;
    padding: 0;
    list-style: none;
}

.resources-card li {
    display: grid;
    gap: var(--wa-space-3xs);
}

.resources-card li span {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-s);
}

@media (max-width: 700px) {
    .new-tab-page {
        padding: var(--wa-space-m);
    }

    .template-section {
        align-items: stretch;
        flex-direction: column;
    }

    .template-actions {
        display: grid;
        justify-content: stretch;
    }

    .resources-card ul {
        grid-template-columns: 1fr;
    }
}
</style>
