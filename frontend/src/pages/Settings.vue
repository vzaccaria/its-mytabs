<script lang="ts">
import { defineComponent } from "vue";
import { SettingSchema } from "../zod.ts";
import { baseURL, checkFetch, generalError, getSetting, successMessage } from "../app.js";
import { ScrollMode } from "@coderline/alphatab";

type PendingAction = "load" | "save" | "reset";

export default defineComponent({
    computed: {
        ScrollMode() {
            return ScrollMode;
        },
        pendingActionTitle(): string {
            if (this.pendingAction === "load") return "Load settings from server?";
            if (this.pendingAction === "save") return "Save settings to server?";
            return "Reset local settings?";
        },
        pendingActionDescription(): string {
            if (this.pendingAction === "load") return "Your local settings will be replaced by the settings stored on the server.";
            if (this.pendingAction === "save") return "The settings stored on the server will be replaced by your current local settings.";
            return "Your local settings will return to defaults. Server settings will not be changed.";
        },
    },
    data() {
        return {
            setting: SettingSchema.parse({}),
            isProcessing: false,
            pendingAction: null as PendingAction | null,
        };
    },
    mounted() {
        this.setting = getSetting();
    },
    methods: {
        requestAction(action: PendingAction) {
            this.pendingAction = action;
        },
        closeActionDialog(event?: Event) {
            if (this.isProcessing) {
                event?.preventDefault();
                return;
            }
            this.pendingAction = null;
        },
        async confirmAction() {
            const action = this.pendingAction;
            if (!action || this.isProcessing) return;
            if (action === "load") await this.loadFromServer();
            else if (action === "save") await this.saveToServer();
            else await this.resetToDefault();
            this.pendingAction = null;
        },
        async loadFromServer() {
            try {
                this.isProcessing = true;
                const res = await fetch(baseURL + "/api/settings", {
                    credentials: "include",
                });
                await checkFetch(res);
                const data = await res.json();
                const parsed = SettingSchema.parse(data.setting || {});
                this.setting = parsed;
                localStorage.setItem("userSetting", JSON.stringify(parsed));
                successMessage("Settings loaded from server");
            } catch (error) {
                generalError(error);
            } finally {
                this.isProcessing = false;
            }
        },
        async saveToServer() {
            try {
                this.isProcessing = true;
                const parsedSetting = SettingSchema.parse(this.setting);
                const res = await fetch(baseURL + "/api/settings", {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(parsedSetting),
                });
                await checkFetch(res);
                successMessage("Settings saved to server");
            } catch (error) {
                generalError(error);
            } finally {
                this.isProcessing = false;
            }
        },
        async resetToDefault() {
            try {
                this.isProcessing = true;
                const defaults = SettingSchema.parse({});
                this.setting = defaults;
                localStorage.setItem("userSetting", JSON.stringify(defaults));
                successMessage("Local settings reset to defaults");
            } catch (error) {
                generalError(error);
            } finally {
                this.isProcessing = false;
            }
        },
    },
    watch: {
        setting: {
            handler(newSetting) {
                const parsedSetting = SettingSchema.parse(newSetting);
                localStorage.setItem("userSetting", JSON.stringify(parsedSetting));
            },
            deep: true,
        },
    },
});
</script>

<template>
    <section class="settings-page" aria-labelledby="settings-title">
        <header class="settings-header">
            <p class="eyebrow">Preferences</p>
            <h1 id="settings-title">Settings</h1>
            <p>Player, notation, library, and synchronization preferences are stored locally as you change them.</p>
        </header>

        <div class="settings-grid">
            <wa-card class="settings-card">
                <h2 slot="header">
                    <wa-icon name="music"></wa-icon>
                    Tab Player
                </h2>
                <div class="settings-form">
                    <wa-select label="Style" :value="setting.scoreStyle" @change="setting.scoreStyle = $event.target.value">
                        <wa-option value="tab">Tab</wa-option>
                        <wa-option value="score">Score</wa-option>
                        <wa-option value="score-tab">Tab + Score</wa-option>
                        <wa-option value="horizontal-tab">Horizontal Tab</wa-option>
                    </wa-select>

                    <wa-select label="Tab/Score Color" :value="setting.scoreColor" @change="setting.scoreColor = $event.target.value">
                        <wa-option value="light">Light</wa-option>
                        <wa-option value="dark">Dark</wa-option>
                    </wa-select>

                    <wa-select
                        label="Tab/Score Display Scale"
                        :value="String(setting.scale)"
                        @change="setting.scale = Number($event.target.value)"
                    >
                        <wa-option value="0.8">80%</wa-option>
                        <wa-option value="1">100%</wa-option>
                        <wa-option value="1.1">110%</wa-option>
                        <wa-option value="1.2">120%</wa-option>
                        <wa-option value="1.3">130% (default)</wa-option>
                        <wa-option value="1.4">140%</wa-option>
                        <wa-option value="1.5">150%</wa-option>
                        <wa-option value="2">200%</wa-option>
                        <wa-option value="3">300%</wa-option>
                    </wa-select>

                    <wa-select
                        label="Scroll"
                        hint="Horizontal Tab always uses Smooth Scroll."
                        :value="String(setting.scrollMode)"
                        :disabled="setting.scoreStyle === 'horizontal-tab'"
                        @change="setting.scrollMode = Number($event.target.value)"
                    >
                        <wa-option :value="String(ScrollMode.OffScreen)">Scroll when needed</wa-option>
                        <wa-option :value="String(ScrollMode.Off)">Off</wa-option>
                        <wa-option :value="String(ScrollMode.Smooth)">Smooth Scroll</wa-option>
                    </wa-select>

                    <wa-switch :checked="setting.showKeySignature" @change="setting.showKeySignature = $event.target.checked">
                        Show key signature
                    </wa-switch>
                    <wa-switch :checked="setting.toolbarAutoHide" @change="setting.toolbarAutoHide = $event.target.checked">
                        Auto-hide bottom toolbar
                    </wa-switch>
                </div>
            </wa-card>

            <wa-card class="settings-card">
                <h2 slot="header">
                    <wa-icon name="wand-magic-sparkles"></wa-icon>
                    Assists
                </h2>
                <div class="settings-form">
                    <wa-select label="Note Color" :value="setting.noteColor" @change="setting.noteColor = $event.target.value">
                        <wa-option value="none">No Color</wa-option>
                        <wa-option value="rocksmith">Rocksmith 2014 Color Scheme</wa-option>
                        <wa-option value="louis-bass-v">Louis' 5-string Bass Color Scheme</wa-option>
                    </wa-select>

                    <wa-select label="Cursor Style" :value="setting.cursor" @change="setting.cursor = $event.target.value">
                        <wa-option value="invisible">No Cursor</wa-option>
                        <wa-option value="animated">Cursor (Smooth)</wa-option>
                        <wa-option value="instant">Cursor (Instant)</wa-option>
                        <wa-option value="bar">Bar</wa-option>
                    </wa-select>

                    <wa-callout variant="brand" appearance="plain" size="s">
                        <wa-icon slot="icon" name="circle-info"></wa-icon>
                        Cursor (Instant) makes synchronization points easiest to verify.
                    </wa-callout>
                </div>
            </wa-card>

            <wa-card class="settings-card">
                <h2 slot="header">
                    <wa-icon name="list"></wa-icon>
                    Tab List
                </h2>
                <div class="settings-form">
                    <wa-switch :checked="setting.groupByArtist" @change="setting.groupByArtist = $event.target.checked">
                        Group tabs by artist
                    </wa-switch>
                    <p class="setting-note">When enabled, Home groups matching artist names case-insensitively.</p>
                </div>
            </wa-card>

            <wa-card class="settings-card server-settings">
                <h2 slot="header">
                    <wa-icon name="cloud-arrow-up"></wa-icon>
                    Server Settings
                </h2>
                <p>Move preferences between this browser and the server, or reset only this browser.</p>
                <div class="settings-actions">
                    <wa-button appearance="outlined" :disabled="isProcessing" @click="requestAction('load')">
                        <wa-icon name="cloud-arrow-down"></wa-icon>
                        Load from Server
                    </wa-button>
                    <wa-button appearance="outlined" :disabled="isProcessing" @click="requestAction('save')">
                        <wa-icon name="cloud-arrow-up"></wa-icon>
                        Save to Server
                    </wa-button>
                    <wa-button variant="danger" appearance="outlined" :disabled="isProcessing" @click="requestAction('reset')">
                        <wa-icon name="rotate-left"></wa-icon>
                        Reset Local
                    </wa-button>
                </div>
            </wa-card>
        </div>
    </section>

    <wa-dialog
        v-if="pendingAction"
        :label="pendingActionTitle"
        open
        @wa-hide="closeActionDialog"
    >
        <p>{{ pendingActionDescription }}</p>
        <div slot="footer" class="dialog-actions">
            <wa-button appearance="plain" :disabled="isProcessing" @click="closeActionDialog">Cancel</wa-button>
            <wa-button
                :variant="pendingAction === 'reset' ? 'danger' : 'brand'"
                appearance="filled"
                :loading="isProcessing"
                :disabled="isProcessing"
                @click="confirmAction"
            >
                {{ pendingAction === "load" ? "Load settings" : pendingAction === "save" ? "Save settings" : "Reset local" }}
            </wa-button>
        </div>
    </wa-dialog>
</template>

<style scoped>
.settings-page {
    width: min(100%, 1040px);
    margin-inline: auto;
    padding: var(--wa-space-xl);
}

.settings-header {
    margin-block-end: var(--wa-space-xl);
}

.eyebrow,
.settings-header h1,
.settings-header p {
    margin: 0;
}

.eyebrow {
    color: var(--wa-color-text-quiet);
    font-size: var(--wa-font-size-xs);
    font-weight: var(--wa-font-weight-bold);
    letter-spacing: 0.1em;
    text-transform: uppercase;
}

.settings-header h1 {
    margin-block-start: var(--wa-space-3xs);
    font-size: var(--wa-font-size-2xl);
}

.settings-header p {
    max-width: 48rem;
    margin-block-start: var(--wa-space-xs);
    color: var(--wa-color-text-quiet);
}

.settings-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: var(--wa-space-l);
}

.settings-card h2 {
    display: flex;
    align-items: center;
    gap: var(--wa-space-xs);
    margin: 0;
    font-size: var(--wa-font-size-l);
}

.settings-form {
    display: grid;
    gap: var(--wa-space-m);
}

.setting-note,
.server-settings > p {
    margin: 0;
    color: var(--wa-color-text-quiet);
}

.settings-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--wa-space-xs);
    margin-block-start: var(--wa-space-m);
}

.dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: var(--wa-space-xs);
}

@media (max-width: 760px) {
    .settings-page {
        padding: var(--wa-space-m);
    }

    .settings-grid {
        grid-template-columns: 1fr;
    }

    .settings-actions {
        display: grid;
    }
}
</style>
