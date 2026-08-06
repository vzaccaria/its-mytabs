<script>
import { defineComponent } from "vue";
import { authClient } from "../auth-client.ts";
import { baseURL, generalError, successMessage } from "../app.js";

export default defineComponent({
    data() {
        return {
            processing: false,
            email: "",
            password: "",
            repeatPassword: "",
            error: "",
        };
    },
    async mounted() {
        const res = await fetch(baseURL + "/api/is-finish-setup");
        const isFinishSetup = await res.json();
        if (isFinishSetup) {
            await this.$router.push("/");
        }
    },
    methods: {
        async submit() {
            if (this.processing) return;
            this.error = "";
            if (this.password !== this.repeatPassword) {
                this.error = "Passwords do not match";
                generalError(new Error(this.error));
                return;
            }

            this.processing = true;
            try {
                const { error } = await authClient.signUp.email({
                    email: this.email,
                    name: "Admin",
                    password: this.password,
                });

                if (error) {
                    throw new Error(error.message || "Unable to create the account");
                }

                await this.$router.push("/");
                successMessage("Admin account created");
            } catch (error) {
                this.error = error instanceof Error ? error.message : "Unable to create the account";
                generalError(error);
            } finally {
                this.processing = false;
            }
        },
    },
});
</script>

<template>
    <main class="auth-page" data-cy="setup-form">
        <wa-card class="auth-card">
            <div slot="header" class="auth-heading">
                <wa-icon name="guitar" aria-hidden="true"></wa-icon>
                <div>
                    <h1>It's MyTabs</h1>
                    <p>{{ $t("Create your admin account") }}</p>
                </div>
            </div>

            <form class="auth-form" @submit.prevent="submit">
                <wa-input
                    type="email"
                    :label="$t('Email')"
                    :placeholder="$t('Username')"
                    autocomplete="email"
                    required
                    autofocus
                    :value="email"
                    @input="email = $event.target.value"
                ></wa-input>

                <wa-input
                    type="password"
                    :label="$t('Password')"
                    :placeholder="$t('Password')"
                    autocomplete="new-password"
                    password-toggle
                    required
                    :value="password"
                    @input="password = $event.target.value"
                ></wa-input>

                <wa-input
                    type="password"
                    :label="$t('Repeat Password')"
                    :placeholder="$t('Repeat Password')"
                    autocomplete="new-password"
                    password-toggle
                    required
                    :value="repeatPassword"
                    @input="repeatPassword = $event.target.value"
                ></wa-input>

                <wa-callout v-if="error" variant="danger" appearance="outlined" size="s" aria-live="assertive">
                    <wa-icon slot="icon" name="circle-exclamation"></wa-icon>
                    {{ error }}
                </wa-callout>

                <wa-button type="submit" variant="brand" appearance="filled" :loading="processing" :disabled="processing">
                    {{ processing ? $t("Creating…") : $t("Create") }}
                </wa-button>
            </form>
        </wa-card>
    </main>
</template>

<style scoped>
.auth-page {
    display: grid;
    min-height: calc(100vh - 8rem);
    place-items: center;
    padding: var(--wa-space-xl) var(--wa-space-m);
}

.auth-card {
    width: min(100%, 410px);
}

.auth-heading {
    display: flex;
    align-items: center;
    gap: var(--wa-space-m);
}

.auth-heading > wa-icon {
    padding: var(--wa-space-s);
    border-radius: var(--wa-border-radius-l);
    background: var(--wa-color-brand-fill-quiet);
    color: var(--wa-color-brand-on-quiet);
    font-size: var(--wa-font-size-xl);
}

.auth-heading h1,
.auth-heading p {
    margin: 0;
}

.auth-heading h1 {
    font-size: var(--wa-font-size-xl);
}

.auth-heading p {
    margin-block-start: var(--wa-space-3xs);
    color: var(--wa-color-text-quiet);
}

.auth-form {
    display: grid;
    gap: var(--wa-space-m);
}

.auth-form > wa-button {
    width: 100%;
}
</style>
