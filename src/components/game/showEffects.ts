import { useEffect, useRef, useState } from 'react'

export type Cue = 'intro' | 'question' | 'confirm' | 'correct' | 'wrong' | 'reveal' | 'move' | 'points' | 'tick' | 'end' | 'win'
type MusicMode = 'off' | 'lobby' | 'play' | 'speed' | 'review' | 'win'
const melodies: Record<Cue, number[]> = {
  intro: [262,392,523,659,784], question: [440,660], confirm: [660,880],
  correct: [523,659,784,1047], wrong: [185,123], reveal: [392,523,659], move: [330,495],
  points: [523,784,1047], tick: [660], end: [440,220,220], win: [392,523,659,784,659,1047],
}
const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
function tone(ctx: AudioContext, bus: AudioNode, start: number, frequency: number, duration: number, level: number, type: OscillatorType = 'sine', endFrequency = frequency) {
  const osc = ctx.createOscillator(), gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(frequency, start)
  osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration)
  gain.gain.setValueAtTime(.0001, start)
  gain.gain.exponentialRampToValueAtTime(Math.max(.0001, level), start + .008)
  gain.gain.exponentialRampToValueAtTime(.0001, start + duration)
  osc.connect(gain); gain.connect(bus)
  osc.start(start); osc.stop(start + duration + .01)
  osc.onended = () => { osc.disconnect(); gain.disconnect() }
}
function drum(ctx: AudioContext, bus: AudioNode, start: number, duration: number, level: number, cutoff: number) {
  const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i=0;i<data.length;i++) data[i] = Math.random()*2-1
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain()
  src.buffer = buffer; filter.type = 'highpass'; filter.frequency.value = cutoff
  gain.gain.setValueAtTime(level,start); gain.gain.exponentialRampToValueAtTime(.0001,start+duration)
  src.connect(filter); filter.connect(gain); gain.connect(bus); src.start(start)
  src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect() }
}
const chords = [[48,60,64,67,69],[45,57,60,64,67],[41,57,60,64,65],[43,55,59,62,65]]
const tempos: Record<MusicMode,number> = {off:110,lobby:116,play:112,speed:144,review:96,win:124}
export function useShowAudio(event: string, cue: Cue, mode: MusicMode) {
  const [enabled, setEnabled] = useState(false)
  const [volume, setVolume] = useState(.8)
  const [musicVolume, setMusicVolume] = useState(.25)
  const context = useRef<AudioContext | null>(null)
  const music = useRef<GainNode | null>(null)
  const effects = useRef<GainNode | null>(null)
  const last = useRef(event)
  const step = useRef(0)
  const next = useRef(0)
  const play = (kind: Cue) => {
    const ctx = context.current, bus = effects.current
    if (!ctx || !bus || ctx.state !== 'running' || volume <= 0) return
    const interval = kind === 'intro' || kind === 'win' ? .16 : kind === 'wrong' ? .18 : .10
    melodies[kind].forEach((frequency,i) => tone(ctx,bus,ctx.currentTime+i*interval,frequency,interval+.10,kind==='wrong'?.16:.22,kind==='wrong'?'sawtooth':kind==='correct'?'triangle':'sine',kind==='wrong'?frequency*.85:frequency))
    if (kind === 'correct' || kind === 'wrong' || kind === 'intro' || kind === 'win') {
      const g = music.current?.gain, now = ctx.currentTime
      if (g) { g.cancelScheduledValues(now); g.setTargetAtTime(musicVolume*.18,now,.015); g.setTargetAtTime(musicVolume,now+melodies[kind].length*interval+.18,.15) }
    }
  }
  useEffect(() => {
    if (last.current === event) return
    last.current = event
    if (enabled && event) play(cue)
  }, [event, cue, enabled, volume, musicVolume])
  useEffect(() => {
    const ctx = context.current
    if (!ctx) return
    effects.current?.gain.setTargetAtTime(volume,ctx.currentTime,.03)
    const g = music.current?.gain
    if (g) { g.cancelScheduledValues(ctx.currentTime); g.setTargetAtTime(musicVolume,ctx.currentTime,.04) }
  }, [volume,musicVolume,enabled])
  useEffect(() => {
    const ctx = context.current, bus = music.current
    if (!enabled || !ctx || !bus || mode === 'off') return
    next.current = ctx.currentTime + .06
    const schedule = () => {
      if (ctx.state !== 'running') return
      if (next.current < ctx.currentTime) next.current = ctx.currentTime + .03
      const beat = 60 / tempos[mode], subdivision = beat / 2
      while (next.current < ctx.currentTime + .12) {
        const n = step.current++, slot = n % 8, chord = chords[Math.floor(n/8)%chords.length], t = next.current
        if (slot % 2 === 0) tone(ctx,bus,t, hz(chord[0]+(slot===6?7:0)),subdivision*.85,.20,'triangle')
        if (slot===0 || slot===4) tone(ctx,bus,t,110,.13,.26,'sine',42)
        if (slot===2 || slot===6) drum(ctx,bus,t,.10,.12,1400)
        drum(ctx,bus,t,.035,slot%2?.065:.035,6500)
        if (slot===1 || slot===3 || slot===5 || slot===7) chord.slice(1).forEach(note=>tone(ctx,bus,t,hz(note),subdivision*.68,.035,'triangle'))
        if (mode==='lobby' || mode==='win') { if (slot===0 || slot===3 || slot===6) tone(ctx,bus,t,hz(chord[1+(slot%4)]+12),subdivision*.85,.045,'sine') }
        next.current += subdivision
      }
    }
    schedule(); const timer = window.setInterval(schedule,40)
    return () => window.clearInterval(timer)
  }, [enabled,mode])
  useEffect(() => () => { void context.current?.close(); context.current = null; music.current = null; effects.current = null }, [])
  const toggle = async () => {
    if (enabled) { setEnabled(false); await context.current?.suspend(); return }
    try {
      if (!context.current) {
        const ctx = new AudioContext(); context.current = ctx
        const limiter = ctx.createDynamicsCompressor(); limiter.connect(ctx.destination)
        music.current = ctx.createGain(); effects.current = ctx.createGain()
        music.current.gain.value = musicVolume; effects.current.gain.value = volume
        music.current.connect(limiter); effects.current.connect(limiter)
      }
      await context.current.resume(); setEnabled(true); play('confirm')
    } catch { setEnabled(false) }
  }
  return { enabled, volume, setVolume, musicVolume, setMusicVolume, toggle }
}
