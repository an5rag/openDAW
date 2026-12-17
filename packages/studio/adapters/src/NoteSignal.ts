import {byte, panic, unitValue, UUID} from "@opendaw/lib-std"
import {MidiData} from "@opendaw/lib-midi"
import {ppqn} from "@opendaw/lib-dsp"

export type NoteSignalOn = { type: "note-on", uuid: UUID.Bytes, pitch: byte, velocity: unitValue, timeStamp?: number }

export type NoteSignalOff = { type: "note-off", uuid: UUID.Bytes, pitch: byte, timeStamp?: number }

export type NoteSignalAudition = {
    type: "note-audition",
    uuid: UUID.Bytes,
    duration: ppqn,
    pitch: byte,
    velocity: unitValue
}

// the sustain pedal travels with the notes, so a pedal and a key keep the order they were played in
export type NoteSignalSustain = { type: "sustain", uuid: UUID.Bytes, down: boolean }

export type NoteSignal = NoteSignalOn | NoteSignalOff | NoteSignalAudition | NoteSignalSustain

export namespace NoteSignal {
    export const on = (uuid: UUID.Bytes, pitch: byte, velocity: unitValue): NoteSignalOn =>
        ({type: "note-on", uuid, pitch, velocity})
    export const off = (uuid: UUID.Bytes, pitch: byte): NoteSignalOff =>
        ({type: "note-off", uuid, pitch})
    export const audition = (uuid: UUID.Bytes, pitch: byte, duration: ppqn, velocity: unitValue): NoteSignalAudition =>
        ({type: "note-audition", uuid, pitch, duration, velocity})
    export const sustain = (uuid: UUID.Bytes, down: boolean): NoteSignalSustain => ({type: "sustain", uuid, down})

    export const isOn = (signal: NoteSignal): signal is NoteSignalOn => signal.type === "note-on"
    export const isOff = (signal: NoteSignal): signal is NoteSignalOff => signal.type === "note-off"
    export const isAudition = (signal: NoteSignal): signal is NoteSignalAudition => signal.type === "note-audition"
    export const isSustain = (signal: NoteSignal): signal is NoteSignalSustain => signal.type === "sustain"

    export const fromEvent = (event: MIDIMessageEvent, uuid: UUID.Bytes): NoteSignal => {
        const data = event.data!
        if (MidiData.isNoteOn(data)) {
            const pitch = MidiData.readPitch(data)
            const velocity = MidiData.readVelocity(data)
            return ({type: "note-on", uuid, pitch, velocity, timeStamp: event.timeStamp})
        } else if (MidiData.isNoteOff(data)) {
            const pitch = MidiData.readPitch(data)
            return ({type: "note-off", uuid, pitch, timeStamp: event.timeStamp})
        }
        return panic("Unknown MIDI event")
    }
}