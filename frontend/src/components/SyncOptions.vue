<script>
import { defineComponent } from "vue";

export default defineComponent({
    props: {
        syncMethod: {
            type: String,
            default: null,
        },
        simpleSync: {
            type: Number,
            default: 0,
        },
        advancedSync: {
            type: String,
            default: "",
        },
    },
    emits: ["update:syncMethod", "update:simpleSync", "update:advancedSync"],
    data() {
        return {
            syncMethodInternal: null,
            simpleSyncInternal: 0,
            simpleSyncSecond: 0,
            advancedSyncInternal: "",
        };
    },
    watch: {
        syncMethodInternal(newMethod) {
            this.$emit("update:syncMethod", newMethod);
        },
        simpleSyncInternal(newSimpleSync) {
            this.$emit("update:simpleSync", newSimpleSync);
        },
        advancedSyncInternal(newAdvancedSync) {
            this.$emit("update:advancedSync", newAdvancedSync);
        },
        simpleSyncSecond(newSecond) {
            this.simpleSyncInternal = newSecond * 1000;
        },
    },
    mounted() {
        this.syncMethodInternal = this.syncMethod;
        this.simpleSyncInternal = this.simpleSync;
        this.advancedSyncInternal = this.advancedSync;

        this.simpleSyncSecond = this.simpleSyncInternal / 1000;
    },
});
</script>

<template>
    <div class="sync-options">
        <wa-select
            label="Synchronization method"
            :value="syncMethodInternal"
            @change="syncMethodInternal = $event.target.value"
        >
            <wa-option value="simple">Simple Sync</wa-option>
            <wa-option value="advanced">Advanced Sync</wa-option>
        </wa-select>

        <template v-if="syncMethodInternal === 'simple'">
            <wa-callout variant="brand" appearance="plain" size="s">
                <wa-icon slot="icon" name="circle-info"></wa-icon>
                Simple Sync is best for songs with a consistent tempo and a score with the correct BPM.
            </wa-callout>
            <wa-number-input
                label="First bar start point"
                hint="Seconds from the start of the backing track."
                step="0.1"
                :value="String(simpleSyncSecond)"
                @input="simpleSyncSecond = Number($event.target.value)"
            ></wa-number-input>
        </template>

        <template v-if="syncMethodInternal === 'advanced'">
            <wa-callout variant="brand" appearance="plain" size="s">
                <wa-icon slot="icon" name="circle-info"></wa-icon>
                <div class="sync-help">
                    <p>Sync the backing track bar by bar with <code>\sync {Bar} {Occurrence} {Offset}</code>.</p>
                    <ul>
                        <li>Bar 0 is the first bar.</li>
                        <li>Offset is in milliseconds (1000 ms = 1 s).</li>
                    </ul>
                    <a href="https://alphatab.net/docs/playground" target="_blank" rel="noopener">Open the alphaTab visual tool</a>
                </div>
            </wa-callout>
            <wa-textarea
                label="Advanced Sync Points"
                rows="10"
                resize="vertical"
                :value="advancedSyncInternal"
                :placeholder='"Example:\n" +
                "\\sync 0 0 36\n" +
                "\\sync 16 0 35425"'
                @input="advancedSyncInternal = $event.target.value"
            ></wa-textarea>
        </template>
    </div>
</template>

<style scoped>
.sync-options {
    display: grid;
    gap: var(--wa-space-m);
}

.sync-help {
    display: grid;
    gap: var(--wa-space-xs);
}

.sync-help p,
.sync-help ul {
    margin: 0;
}

.sync-help code {
    font-family: var(--wa-font-family-code);
}
</style>
