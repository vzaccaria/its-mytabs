import * as z from "zod";
import { ScrollMode } from "@coderline/alphatab";

const DISPLAY_SCALE_VERSION = 1;
const DEFAULT_DISPLAY_SCALE = 1.3;

const SettingObjectSchema = z.object({
    scoreStyle: z.enum(["tab", "score-tab", "score", "auto", "horizontal-tab"]).default("tab"),
    scoreColor: z.enum(["light", "dark"]).default("dark"),
    noteColor: z.enum(["rocksmith", "louis-bass-v", "none"]).default("rocksmith"),
    cursor: z.enum(["animated", "instant", "bar", "invisible"]).default(
        "animated",
    ),
    scrollMode: z.enum(ScrollMode).default(ScrollMode.OffScreen).transform((mode) => mode === ScrollMode.Continuous ? ScrollMode.OffScreen : mode),
    groupByArtist: z.boolean().default(false),
    showKeySignature: z.boolean().default(false),
    scale: z.number().min(0.1).default(DEFAULT_DISPLAY_SCALE),
    displayScaleVersion: z.literal(DISPLAY_SCALE_VERSION).default(DISPLAY_SCALE_VERSION),
    toolbarAutoHide: z.boolean().default(false),
});

export const SettingSchema = z.preprocess((input) => {
    if (typeof input !== "object" || input === null || Array.isArray(input)) return input;

    const setting = { ...input } as Record<string, unknown>;
    if (setting.displayScaleVersion === undefined) {
        if (setting.scale === undefined || setting.scale === 1) setting.scale = DEFAULT_DISPLAY_SCALE;
        setting.displayScaleVersion = DISPLAY_SCALE_VERSION;
    }
    return setting;
}, SettingObjectSchema);
export type Setting = z.infer<typeof SettingSchema>;
