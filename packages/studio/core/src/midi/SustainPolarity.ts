import {byte, isRecord, Option, tryCatch} from "@opendaw/lib-std"

// how a device's sustain pedal reads, kept in this browser like the device ids it is keyed by
export namespace SustainPolarity {
    export const Modes = ["auto", "as-is", "inverted"] as const
    export type Mode = typeof Modes[number]

    const Key = "opendaw:sustain-polarity"
    const detected = new Map<string, boolean>()
    const isMode = (value: unknown): value is Mode => Modes.some(mode => mode === value)
    const load = (): Map<string, Mode> => {
        const {status, value} = tryCatch((): unknown => JSON.parse(localStorage.getItem(Key) ?? "{}"))
        const modes = new Map<string, Mode>()
        if (status === "success" && isRecord(value)) {
            Object.entries(value).forEach(([deviceId, mode]) => {if (isMode(mode)) {modes.set(deviceId, mode)}})
        }
        return modes
    }
    const modes = load()

    export const modeOf = (deviceId: string): Mode => modes.get(deviceId) ?? "auto"

    // choosing a mode, Auto again included, forgets what Auto had decided
    export const setMode = (deviceId: string, mode: Mode): void => {
        modes.set(deviceId, mode)
        detected.delete(deviceId)
        tryCatch(() => localStorage.setItem(Key, JSON.stringify(Object.fromEntries(modes))))
    }

    // what Auto decided for the device, none before its pedal first moved
    export const detectedInverted = (deviceId: string): Option<boolean> => Option.wrap(detected.get(deviceId))

    // Auto takes a device's first pedal message for a press: one that reads up comes from an inverted pedal
    export const isDown = (deviceId: string, value: byte): boolean => {
        const raised = value >= 64
        const mode = modeOf(deviceId)
        if (mode === "as-is") {return raised}
        if (mode === "inverted") {return !raised}
        const inverted = detected.get(deviceId) ?? !raised
        detected.set(deviceId, inverted)
        return raised !== inverted
    }
}
