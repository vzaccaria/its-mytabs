<script>
import { defineComponent } from "vue";
import { authClient, isLoggedIn } from "../auth-client.ts";
import Logo from "../components/Logo.vue";
import LibrarySidebar from "../components/LibrarySidebar.vue";

const SIDEBAR_WIDTH_KEY = "library-sidebar-width";
const MOBILE_QUERY = "(max-width: 900px)";
const MIN_SIDEBAR_WIDTH = 260;
const MAX_SIDEBAR_WIDTH = 560;

export default defineComponent({
    components: {
        Logo,
        LibrarySidebar,
    },
    data() {
        return {
            isLoggedIn: false,
            ready: false,
            isMobile: false,
            libraryDrawerOpen: false,
            sidebarWidth: 300,
            viewportMedia: null,
        };
    },
    async mounted() {
        this.viewportMedia = window.matchMedia(MOBILE_QUERY);
        this.updateViewport(this.viewportMedia);
        this.viewportMedia.addEventListener("change", this.updateViewport);

        try {
            const storedWidth = Number.parseInt(window.localStorage.getItem(SIDEBAR_WIDTH_KEY) ?? "", 10);
            if (Number.isFinite(storedWidth)) {
                this.sidebarWidth = this.clampSidebarWidth(storedWidth);
            }
        } catch {
            this.sidebarWidth = this.clampSidebarWidth(this.sidebarWidth);
        }

        this.isLoggedIn = await isLoggedIn();
        this.ready = true;
    },
    beforeUnmount() {
        this.viewportMedia?.removeEventListener("change", this.updateViewport);
    },
    watch: {
        $route() {
            this.libraryDrawerOpen = false;
        },
    },
    methods: {
        clampSidebarWidth(width) {
            return Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, width));
        },
        updateViewport(media) {
            this.isMobile = media.matches;
            if (!this.isMobile) this.libraryDrawerOpen = false;
        },
        persistSidebarWidth(event) {
            this.sidebarWidth = this.clampSidebarWidth(event.currentTarget.positionInPixels);
            try {
                window.localStorage.setItem(SIDEBAR_WIDTH_KEY, this.sidebarWidth.toString());
            } catch {
                // Storage can be unavailable in private browser contexts.
            }
        },
        async signOut() {
            await authClient.signOut();
            await this.$router.push("/login");
        },
    },
});
</script>

<template>
    <wa-page class="app-page" mobile-breakpoint="900px">
        <div slot="header" class="app-header">
            <Logo />

            <wa-button
                v-if="ready && isLoggedIn && isMobile"
                class="library-toggle"
                appearance="plain"
                size="s"
                aria-label="Open tab library"
                @click="libraryDrawerOpen = true"
            >
                <wa-icon name="folder-tree"></wa-icon>
                <span>Library</span>
            </wa-button>

            <nav v-show="ready" class="primary-navigation" aria-label="Primary navigation">
                <router-link v-if="isLoggedIn" v-slot="{ navigate, isActive }" to="/" custom>
                    <wa-button :appearance="isActive ? 'filled' : 'plain'" size="s" aria-label="Tabs" @click="navigate">
                        <wa-icon name="folder"></wa-icon>
                        <span>Tabs</span>
                    </wa-button>
                </router-link>

                <router-link v-if="isLoggedIn" v-slot="{ navigate, isActive }" to="/new-tab" custom>
                    <wa-button :appearance="isActive ? 'filled' : 'plain'" size="s" aria-label="New Tab" @click="navigate">
                        <wa-icon name="plus"></wa-icon>
                        <span>New Tab</span>
                    </wa-button>
                </router-link>

                <router-link v-slot="{ navigate, isActive }" to="/settings" custom>
                    <wa-button :appearance="isActive ? 'filled' : 'plain'" size="s" aria-label="Settings" @click="navigate">
                        <wa-icon name="gear"></wa-icon>
                        <span>Settings</span>
                    </wa-button>
                </router-link>
            </nav>

            <div v-show="ready" class="account-actions">
                <wa-button v-if="isLoggedIn" appearance="plain" size="s" aria-label="Log out" @click="signOut">
                    <wa-icon name="arrow-right-from-bracket"></wa-icon>
                    <span>Log out</span>
                </wa-button>
                <router-link v-else v-slot="{ navigate }" to="/login" custom>
                    <wa-button appearance="plain" size="s" aria-label="Log in" @click="navigate">
                        <wa-icon name="arrow-right-to-bracket"></wa-icon>
                        <span>Log in</span>
                    </wa-button>
                </router-link>
            </div>
        </div>

        <wa-split-panel
            v-if="ready && isLoggedIn && !isMobile"
            class="dashboard-split"
            primary="start"
            :position-in-pixels="sidebarWidth"
            @wa-reposition="persistSidebarWidth"
        >
            <wa-icon slot="divider" name="grip-vertical" aria-hidden="true"></wa-icon>
            <div slot="start" class="sidebar-panel">
                <LibrarySidebar />
            </div>
            <main slot="end" class="dashboard-content" :class="{ 'player-layout': $route.name === 'tab' }">
                <router-view v-slot="{ Component }">
                    <component :is="Component" :key="$route.fullPath" />
                </router-view>
            </main>
        </wa-split-panel>

        <main v-else-if="ready" class="dashboard-content" :class="{ 'player-layout': $route.name === 'tab' }">
            <router-view v-slot="{ Component }">
                <component :is="Component" :key="$route.fullPath" />
            </router-view>
        </main>

        <wa-drawer
            v-if="ready && isLoggedIn && isMobile"
            label="Tab library"
            placement="start"
            light-dismiss
            :open="libraryDrawerOpen"
            @wa-after-hide="libraryDrawerOpen = false"
        >
            <LibrarySidebar />
        </wa-drawer>
    </wa-page>
</template>

<style scoped>
.app-page {
    min-height: 100vh;
}

.app-page::part(header) {
    position: sticky;
    z-index: 1000;
    top: 0;
    border-bottom: var(--wa-border-width-s) solid var(--wa-color-neutral-border-quiet);
    background: color-mix(in oklab, var(--wa-color-surface-default) 94%, transparent);
    backdrop-filter: blur(12px);
}

.app-page::part(main),
.app-page::part(main-content) {
    min-width: 0;
    padding: 0;
}

.app-header {
    display: flex;
    min-height: 5rem;
    align-items: center;
    gap: var(--wa-space-l);
    padding-inline: var(--wa-space-l);
}

.primary-navigation {
    display: flex;
    min-width: 0;
    flex: 1;
    align-items: center;
    gap: var(--wa-space-xs);
}

.account-actions {
    margin-inline-start: auto;
}

.dashboard-split {
    width: 100%;
    min-height: calc(100vh - 5rem);
    --min: 260px;
    --max: min(560px, calc(100% - 420px));
    --divider-width: 1px;
}

.dashboard-split::part(divider) {
    background: var(--wa-color-neutral-border-quiet);
}

.dashboard-split:focus-within > wa-icon[slot="divider"],
.dashboard-split > wa-icon[slot="divider"] {
    z-index: 1;
    padding: var(--wa-space-xs) 2px;
    border-radius: var(--wa-border-radius-pill);
    background: var(--wa-color-surface-raised);
    color: var(--wa-color-text-quiet);
}

.sidebar-panel {
    min-width: 0;
    height: 100%;
}

.dashboard-content {
    min-width: 0;
    height: 100%;
}

.dashboard-content.player-layout {
    overflow-y: auto;
    height: calc(100vh - 5rem);
    scrollbar-width: thin;
}

wa-drawer {
    --size: min(88vw, 380px);
}

@media (max-width: 900px) {
    .app-header {
        min-height: 4.25rem;
        gap: var(--wa-space-xs);
        padding-inline: var(--wa-space-xs);
    }

    .primary-navigation {
        justify-content: center;
    }

    .primary-navigation wa-button span,
    .account-actions wa-button span,
    .library-toggle span {
        display: none;
    }

    .dashboard-content.player-layout {
        height: calc(100vh - 4.25rem);
    }
}
</style>
