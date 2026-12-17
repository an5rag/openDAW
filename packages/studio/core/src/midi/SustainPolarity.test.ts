import {describe, expect, it} from "vitest"
import {SustainPolarity} from "./SustainPolarity"

describe("SustainPolarity", () => {
    it("reads a pedal whose first message is high as it is", () => {
        expect(SustainPolarity.isDown("plain", 127)).toBe(true)
        expect(SustainPolarity.isDown("plain", 0)).toBe(false)
        expect(SustainPolarity.detectedInverted("plain").unwrap()).toBe(false)
    })

    it("takes a pedal whose first message is low for an inverted one, and stays with that", () => {
        expect(SustainPolarity.isDown("flipped", 0)).toBe(true)
        expect(SustainPolarity.isDown("flipped", 127)).toBe(false)
        expect(SustainPolarity.isDown("flipped", 0)).toBe(true)
        expect(SustainPolarity.detectedInverted("flipped").unwrap()).toBe(true)
    })

    it("counts a half-pressed pedal as down from the middle of its travel", () => {
        SustainPolarity.setMode("half", "as-is")
        expect([63, 64].map(value => SustainPolarity.isDown("half", value))).toEqual([false, true])
    })

    it("follows the mode chosen for a device, and detects again once it is back on auto", () => {
        expect(SustainPolarity.isDown("chosen", 0)).toBe(true)
        SustainPolarity.setMode("chosen", "as-is")
        expect(SustainPolarity.isDown("chosen", 0)).toBe(false)
        SustainPolarity.setMode("chosen", "inverted")
        expect(SustainPolarity.isDown("chosen", 0)).toBe(true)
        SustainPolarity.setMode("chosen", "auto")
        expect(SustainPolarity.detectedInverted("chosen").isEmpty()).toBe(true)
        expect(SustainPolarity.isDown("chosen", 127)).toBe(true)
    })

    it("keeps the chosen mode in this browser", () => {
        SustainPolarity.setMode("stored", "inverted")
        expect(JSON.parse(localStorage.getItem("opendaw:sustain-polarity") ?? "{}").stored).toBe("inverted")
    })
})
