// The live sustain pedal: a key released while the pedal is down keeps sounding until the pedal comes up.
// The instrument outputs the number of sounding voices as DC.
import {describe, expect, it} from "vitest"
import {UUID} from "@opendaw/lib-std"
import {ApparatDeviceBox, AudioUnitBox} from "@opendaw/studio-boxes"
import {ProjectSkeleton, ScriptCompiler} from "@opendaw/studio-adapters"
import {loadFullEngine} from "./helpers/load-full-engine"
import {connectSyncToEngine} from "./helpers/connect-sync"

const INSTRUMENT = `class Processor {
    voices = new Set()
    noteOn(pitch, velocity, cent, id) { this.voices.add(id) }
    noteOff(id) { this.voices.delete(id) }
    process(output, block) {
        const [l, r] = output
        const level = this.voices.size / 100
        for (let i = block.s0; i < block.s1; i++) { l[i] += level; r[i] += level }
    }
}`

type Engine = Awaited<ReturnType<typeof loadFullEngine>>["engine"]
type Step = { quantum: number, action: (engine: Engine) => void }

const voicesPerQuantum = async (steps: ReadonlyArray<Step>, quanta: number): Promise<Array<number>> => {
    const {boxGraph: source, mandatoryBoxes: {rootBox, primaryAudioBusBox}} =
        ProjectSkeleton.empty({createOutputMaximizer: false, createDefaultUser: false})
    source.beginTransaction()
    const unit = AudioUnitBox.create(source, UUID.generate(), box => {
        box.collection.refer(rootBox.audioUnits)
        box.output.refer(primaryAudioBusBox.input)
        box.index.setValue(1)
    })
    const apparat = ApparatDeviceBox.create(source, UUID.generate(), box => {
        box.host.refer(unit.input)
        box.code.setValue("// @apparat js 1 1\n" + INSTRUMENT)
    })
    source.endTransaction()
    new Function(ScriptCompiler.wrap(
        {headerTag: "apparat", registryName: "apparatProcessors", functionName: "apparat"},
        UUID.toString(apparat.address.uuid), 1, INSTRUMENT))()
    const {engine, memory} = await loadFullEngine()
    const sync = connectSyncToEngine(engine, memory, source)
    await sync.settle(); engine.bind(); await sync.settle()
    engine.set_metronome_enabled(0)
    const half = (engine.output_len() >>> 0) >>> 1
    const counts: Array<number> = []
    for (let quantum = 0; quantum < quanta; quantum++) {
        steps.filter(step => step.quantum === quantum).forEach(({action}) => {
            new Uint8Array(memory.buffer, engine.input_reserve(16), 16).set(unit.address.uuid)
            action(engine)
        })
        engine.render()
        counts.push(Math.round(new Float32Array(memory.buffer, engine.output_ptr(), half)[half - 1] * 100))
    }
    sync.close()
    return counts
}

describe("live sustain pedal (wasm engine)", () => {
    it("holds a released key until the pedal comes up, and never stacks a restruck pitch", async () => {
        const counts = await voicesPerQuantum([
            {quantum: 10, action: engine => engine.note_signal_on(60, 0.8)},
            {quantum: 20, action: engine => engine.note_signal_sustain(1)},
            {quantum: 30, action: engine => engine.note_signal_off(60)},
            {quantum: 50, action: engine => engine.note_signal_on(60, 0.8)},
            {quantum: 60, action: engine => engine.note_signal_off(60)},
            {quantum: 80, action: engine => engine.note_signal_sustain(0)}
        ], 100)
        expect([15, 40, 55, 70, 90].map(quantum => counts[quantum])).toEqual([1, 1, 1, 1, 0])
        expect(Math.max(...counts)).toBe(1)
    }, 60000)

    it("ends what the pedal holds when the transport stops, and the pedal keeps working", async () => {
        const counts = await voicesPerQuantum([
            {quantum: 0, action: engine => engine.play()},
            {quantum: 10, action: engine => engine.note_signal_on(60, 0.8)},
            {quantum: 20, action: engine => engine.note_signal_sustain(1)},
            {quantum: 30, action: engine => engine.note_signal_off(60)},
            {quantum: 50, action: engine => engine.stop()},
            {quantum: 70, action: engine => engine.note_signal_on(62, 0.8)},
            {quantum: 80, action: engine => engine.note_signal_off(62)},
            {quantum: 100, action: engine => engine.note_signal_sustain(0)}
        ], 120)
        expect([40, 60, 90, 110].map(quantum => counts[quantum])).toEqual([1, 0, 1, 0])
    }, 60000)
})
