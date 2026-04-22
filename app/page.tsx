'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  ALPHABET,
  chr,
  ord,
  EnigmaState,
  processChar,
  TraceStep,
  fastProcessString,
} from '@/lib/enigma';
import { AnimatePresence, motion } from 'motion/react';

const ENIGMA_KEYS = [
  ['Q', 'W', 'E', 'R', 'T', 'Z', 'U', 'I', 'O'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K'],
  ['P', 'Y', 'X', 'C', 'V', 'B', 'N', 'M', 'L'],
];

const INITIAL_STATE: EnigmaState = {
  r1_type: 'I', // Left
  r2_type: 'II',
  r3_type: 'III', // Right
  r1_pos: 0,
  r2_pos: 0,
  r3_pos: 0,
  r1_ring: 0,
  r2_ring: 0,
  r3_ring: 0,
  reflector: 'B',
  plugboard: {},
};

export default function EnigmaMachine() {
  const [state, setState] = useState<EnigmaState>(INITIAL_STATE);
  const stateRef = useRef<EnigmaState>(INITIAL_STATE);
  const [inputText, setInputText] = useState('');
  const [outputText, setOutputText] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [activeLamp, setActiveLamp] = useState<string | null>(null);
  const [traces, setTraces] = useState<{ in: string; out: string; steps: TraceStep[] }[]>([]);
  const [plugboardInput, setPlugboardInput] = useState('');

  // Turing Bombe State
  const [bombeCrib, setBombeCrib] = useState('');
  const [bombeStatus, setBombeStatus] = useState<'idle' | 'running' | 'found' | 'failed'>('idle');
  const [bombeResult, setBombeResult] = useState<{r1: string, r2: string, r3: string, plaintext: string} | null>(null);
  const [bombeProgress, setBombeProgress] = useState(0);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const pressKey = React.useCallback((key: string) => {
    setActiveKey(key);
    
    const currentState = stateRef.current;
    const result = processChar(key, currentState);
    
    stateRef.current = result.newState;

    setState(result.newState);
    setInputText((prev) => prev + key);
    setOutputText((prev) => prev + result.char);
    setActiveLamp(result.char);
    setTraces((prev) => [{ in: key, out: result.char, steps: result.trace }, ...prev].slice(0, 50));
  }, []);

  const handleCharClick = (key: string) => {
    pressKey(key);
    setTimeout(() => {
      setActiveKey(null);
      setActiveLamp(null);
    }, 200); // Visual feedback clear for clicks
  };

  useEffect(() => {
    const handleKeydown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT' || document.activeElement?.tagName === 'SELECT') return;
      const key = e.key.toUpperCase();
      if (ALPHABET.includes(key) && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
        pressKey(key);
      }
    };

    const handleKeyup = (e: KeyboardEvent) => {
      const key = e.key.toUpperCase();
      // Use set timeout to allow the active key state to be cleared properly without relying on outdated state in the closure
      setActiveKey((prev) => {
        if (prev === key) {
           setActiveLamp(null);
           return null;
        }
        return prev;
      });
    };

    window.addEventListener('keydown', handleKeydown);
    window.addEventListener('keyup', handleKeyup);
    return () => {
      window.removeEventListener('keydown', handleKeydown);
      window.removeEventListener('keyup', handleKeyup);
    };
  }, [pressKey]);

  const resetMachine = () => {
    setState(INITIAL_STATE);
    setInputText('');
    setOutputText('');
    setTraces([]);
    setPlugboardInput('');
  };

  // Build plugboard from input like "AB CD"
  const updatePlugboard = (input: string) => {
    setPlugboardInput(input);
    const pairs = input.toUpperCase().split(' ').filter((p) => p.length === 2);
    const newPlugboard: Record<string, string> = {};
    let valid = true;
    const seen = new Set<string>();

    pairs.forEach((pair) => {
      const a = pair[0];
      const b = pair[1];
      if (seen.has(a) || seen.has(b) || a === b || !ALPHABET.includes(a) || !ALPHABET.includes(b)) {
        valid = false;
      }
      seen.add(a);
      seen.add(b);
      newPlugboard[a] = b;
      newPlugboard[b] = a;
    });

    if (valid) {
      setState((prev) => ({ ...prev, plugboard: newPlugboard }));
    }
  };

  const runBombe = () => {
    if (!bombeCrib || !outputText) return;
    setBombeStatus('running');
    setBombeResult(null);
    setBombeProgress(0);

    const targetCipher = outputText.replace(/\s+/g, '');
    const crib = bombeCrib.toUpperCase().replace(/\s+/g, '');

    const runChunk = (currentR1: number) => {
        if (currentR1 >= 26) {
           setBombeStatus('failed');
           return;
        }

        for (let r2 = 0; r2 < 26; r2++) {
            for (let r3 = 0; r3 < 26; r3++) {
                 const s: EnigmaState = { ...stateRef.current, r1_pos: currentR1, r2_pos: r2, r3_pos: r3 };
                 const decrypted = fastProcessString(targetCipher, s);
                 if (decrypted.includes(crib)) {
                     setBombeResult({
                         r1: chr(currentR1),
                         r2: chr(r2),
                         r3: chr(r3),
                         plaintext: decrypted,
                     });
                     setBombeStatus('found');
                     return;
                 }
            }
        }
        
        setBombeProgress(Math.floor((currentR1 / 25) * 100));
        requestAnimationFrame(() => runChunk(currentR1 + 1));
    };
    
    // Slight delay to allow UI to render "running" state
    setTimeout(() => {
        runChunk(0);
    }, 50);
  };

  const formattedOutput = outputText.match(/.{1,5}/g)?.join(' ') || '';

  return (
    <div className="bg-[#1a1410] text-[#d4c3b5] font-sans flex flex-col items-center p-4 lg:p-6 min-h-screen overflow-x-hidden selection:bg-[#ff4400]/30 text-sm">
      <div className="w-full max-w-7xl bg-[#332b24] rounded-xl border-[10px] lg:border-[12px] border-[#221a14] shadow-2xl flex flex-col relative overflow-hidden flex-1 min-h-[calc(100vh-3rem)]">
        <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: 'radial-gradient(circle, #ffffff 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
        
        <div className="h-auto md:h-16 border-b-2 border-[#1a1410] bg-[#2a221b] p-4 md:px-8 flex flex-col md:flex-row items-center justify-between z-10 gap-4 shrink-0">
          <div className="flex items-center gap-4 w-full md:w-auto">
            <div className="w-4 h-4 bg-[#ff4400] rounded-full animate-pulse shadow-[0_0_8px_#ff4400] shrink-0"></div>
            <h1 className="text-[#d4c3b5] font-serif italic text-xl md:text-2xl tracking-widest uppercase truncate">
              Enigma Machine <span className="text-xs font-sans opacity-60 not-italic ml-2 hidden sm:inline">MODEL I/M3 No. 42921</span>
            </h1>
          </div>
          <div className="flex w-full md:w-auto justify-between md:justify-end gap-6 items-center">
            <div className="flex gap-2 lg:gap-6 text-[10px] text-[#8c786a] uppercase tracking-widest font-bold">
              <span className="hidden lg:inline">Bletchley Internal Use Only</span>
              <span className="text-[#ffcc00] animate-pulse">Secure Link: Established</span>
            </div>
          </div>
        </div>

        {/* MAIN CONTENT WRAPPER */}
        <div className="flex flex-col xl:flex-row flex-1 p-4 lg:p-6 gap-6 z-10 w-full overflow-y-auto">
          
          {/* LEFT 2/3: ROTORS + KEYBOARD + TRACE */}
          <div className="w-full xl:w-2/3 flex flex-col gap-6">
            
            {/* ROTOR ASSEMBLY */}
            <div className="bg-[#252525] p-4 lg:p-6 rounded-lg border-2 border-[#1a1410] shadow-inner flex flex-col items-center gap-4 relative z-10 w-full shrink-0">
              <div className="flex flex-col sm:flex-row justify-between w-full gap-6 items-center">
                
                <div className="text-[#8c786a] text-[10px] uppercase font-bold tracking-[0.3em] flex flex-col justify-end whitespace-nowrap">
                  Rotor Assembly (Walzen)
                </div>

                <div className="flex gap-4 justify-center">
                  {[1, 2, 3].map((rotorNum) => {
                    const r = rotorNum as 1|2|3;
                    const rType = state[`r${r}_type` as keyof EnigmaState] as string;
                    const rPos = state[`r${r}_pos` as keyof EnigmaState] as number;
                    const rRing = state[`r${r}_ring` as keyof EnigmaState] as number;
                    
                    return (
                      <div key={rotorNum} className="flex flex-col items-center gap-2">
                        <label className="text-[10px] text-[#d4c3b5] opacity-50 uppercase">Rotor {['I', 'II', 'III'][rotorNum-1]}</label>
                        <div className="w-20 md:w-24 bg-[#151515] rounded border-2 border-[#444] flex flex-col items-center justify-between p-2 shadow-2xl relative group pb-3">
                          
                          <select 
                            value={rType}
                            onChange={(e) => setState(prev => ({...prev, [`r${r}_type`]: e.target.value}))}
                            className="bg-transparent text-[#ffcc00] hover:text-[#ffdd44] font-bold outline-none text-center appearance-none cursor-pointer border-b border-[#333] hover:border-[#ffcc00] transition-colors w-12 text-sm z-20 mb-2 pb-1"
                          >
                            {['I', 'II', 'III', 'IV', 'V'].map(t => <option key={t} value={t} className="bg-[#111]">{t}</option>)}
                          </select>

                          <div className="h-full w-full flex flex-col items-center relative gap-1">
                            {/* UP Button */}
                            <button 
                                onClick={() => setState(prev => ({...prev, [`r${r}_pos`]: (rPos + 25) % 26}))} 
                                className="w-full text-center hover:bg-white/5 border-b border-[#333] cursor-pointer"
                            >
                                <span className="text-[#ffcc00] font-mono text-lg opacity-30 group-hover:opacity-100 transition-opacity">{chr(rPos - 1)}</span>
                            </button>
                            
                            {/* CURRENT Char */}
                            <div className="h-10 w-full flex items-center justify-center text-[#ffcc00] font-mono text-2xl md:text-3xl font-bold bg-[#111] shadow-[inset_0_0_10px_#000] border border-[#222]">
                                {chr(rPos)}
                            </div>
                            
                            {/* DOWN Button */}
                            <button 
                                onClick={() => setState(prev => ({...prev, [`r${r}_pos`]: (rPos + 1) % 26}))} 
                                className="w-full text-center hover:bg-white/5 border-t border-[#333] cursor-pointer"
                            >
                                <span className="text-[#ffcc00] font-mono text-lg opacity-30 group-hover:opacity-100 transition-opacity">{chr(rPos + 1)}</span>
                            </button>
                          </div>
                        </div>

                        <div className="text-[9px] text-[#8c786a] uppercase flex flex-col items-center mt-2 font-bold tracking-widest flex-1 justify-end">
                          <span>Ringstellung</span>
                          <select 
                            value={chr(rRing)}
                            onChange={(e) => setState(prev => ({...prev, [`r${r}_ring`]: ord(e.target.value)}))}
                            className="bg-[#222] border border-[#333] rounded px-1 mt-1 text-[#aaa] outline-none appearance-none text-center cursor-pointer hover:text-white w-10 text-[10px]"
                          >
                            {ALPHABET.split('').map(c => <option key={c} value={c} className="bg-[#111]">{c}</option>)}
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>

              </div>
            </div>

            {/* LAMPBOARD & KEYBOARD */}
            <div className="flex-1 bg-[#1a1a1a] rounded-lg p-4 lg:p-6 pb-12 border-b-4 border-[#000] relative shadow-xl overflow-hidden flex flex-col gap-6 w-full shrink-0">
              
              <div 
                className="absolute bottom-4 right-2 md:right-4 bg-[#333] px-1.5 py-3 rounded border border-[#555] text-[10px] text-[#aaa] font-bold uppercase tracking-widest z-20 flex items-center justify-center rotate-180 shadow-md opacity-80"
                style={{ writingMode: 'vertical-rl' }}
              >
                Lampboard Display
              </div>

              <div className="flex flex-col gap-4 relative z-10">
                {ENIGMA_KEYS.map((row, i) => (
                  <div key={`lamp-row-${i}`} className="flex justify-center gap-3 md:gap-4" style={{ paddingLeft: `${i * 1.5}rem` }}>
                    {row.map(char => {
                      const isActive = char === activeLamp;
                      return (
                        <div 
                          key={`lamp-${char}`}
                          className={`w-9 h-9 md:w-12 md:h-12 rounded-full border-2 border-[#444] flex items-center justify-center font-bold text-sm md:text-xl transition-all duration-75 relative
                            ${isActive 
                              ? 'text-[#000] bg-[#ffcc00] shadow-[0_0_25px_rgba(255,204,0,0.8)] border-[#ffcc00] scale-105' 
                              : 'text-[#222] bg-[#332211]'
                            }`}
                        >
                          <span className="relative z-10">{char}</span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* KEYBOARD */}
              <div className="flex flex-col gap-3 md:gap-4 relative z-10 mt-2">
                 {ENIGMA_KEYS.map((row, i) => (
                  <div key={`key-row-${i}`} className="flex justify-center gap-2 md:gap-4" style={{ paddingLeft: `${i * 2}rem` }}>
                    {row.map(char => {
                      const isPressed = char === activeKey;
                      return (
                        <button 
                          key={`key-${char}`}
                          onPointerDown={(e) => { e.preventDefault(); handleCharClick(char); }}
                          className={`w-10 h-10 md:w-12 md:h-12 rounded-full border-2 flex items-center justify-center font-bold text-lg md:text-xl transition-all duration-75 focus:outline-none shrink-0
                            ${isPressed 
                              ? 'bg-[#111] border-[#000] text-[#888] translate-y-1' 
                              : 'bg-[#222] border-[#444] text-[#d4c3b5] shadow-[0_4px_0_#000] hover:bg-[#333]'
                            } active:translate-y-1 active:shadow-none active:bg-[#111]`}
                        >
                          {char}
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* TRACE VISUALIZER / LOGIC TRACE */}
            <div className="bg-[#111] rounded-lg border-2 border-[#000] p-4 flex flex-col shadow-inner h-48 lg:h-56 relative min-h-[160px] shrink-0">
              <div className="text-[#5a4e44] text-[9px] uppercase font-bold tracking-widest mb-2 shrink-0">Signal Trace Monitor</div>
              
              <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar font-mono text-[11px] text-[#55ff55] flex flex-col gap-2 opacity-80 pb-2 leading-relaxed">
                <AnimatePresence>
                  {traces.map((trace, idx) => (
                    <motion.div 
                      initial={{ opacity: 0, x: -5 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="mb-1"
                      key={`${idx}-${trace.in}`}
                    >
                      <p>{`> Input: [ ${trace.in} ]`}</p>
                      <p className="opacity-70">{`> Path: ${trace.steps.map(s => s.char).join(' → ')}`}</p>
                      <p>{`> Output: [ ${trace.out} ]`}</p>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {traces.length === 0 && (
                  <p className="text-[#ffcc00] animate-pulse mt-1">_ READY FOR NEXT KEYPRESS</p>
                )}
              </div>
            </div>
            
          </div> {/* End left 2/3 area */}

          {/* RIGHT SIDE: PLUGBOARD & OUTPUT */}
          <div className="w-full xl:w-1/3 flex flex-col gap-6 shrink-0">
              
            {/* PLUGBOARD */}
            <div className="flex-1 bg-[#151515] rounded-lg border-2 border-[#444] p-4 xl:p-6 shadow-xl flex flex-col min-h-[400px]">
              <div className="text-[#d4c3b5] text-xs uppercase font-bold tracking-widest mb-4 flex justify-between items-center shrink-0">
                <span>Plugboard</span>
                <span className="text-[#444] text-[10px]">Steckbrett</span>
              </div>
              
              <div className="mb-4 shrink-0">
                <input 
                  type="text" 
                  placeholder="e.g. AB CD EZ" 
                  value={plugboardInput}
                  onChange={(e) => updatePlugboard(e.target.value)}
                  className="bg-[#111] border border-[#333] rounded px-3 py-2 w-full text-[#ffcc00] uppercase font-mono text-sm focus:outline-none focus:border-[#555] placeholder-[#444]"
                />
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-2 gap-2 text-[10px] mb-6 overflow-auto custom-scrollbar content-start">
                {Object.keys(state.plugboard).length > 0 && Array.from(new Set(Object.values(state.plugboard))).map((char, idx) => {
                  const mate = Object.keys(state.plugboard).find(k => state.plugboard[k] === char);
                  if (mate && mate < char) return null;
                  
                  // Pick colors based on index to mimic cables
                  const colors = ['bg-red-600', 'bg-blue-600', 'bg-green-600', 'bg-yellow-600', 'bg-purple-600', 'bg-orange-600'];
                  const color = colors[idx % colors.length];

                  return (
                    <div key={idx} className="flex items-center justify-center gap-2 bg-[#222] p-2 rounded border border-[#333]">
                      <div className={`w-2 h-2 ${color} rounded-full flex-shrink-0`}></div>
                      <span className="text-[#aaa] font-bold text-xs">{mate} ←→ {char}</span>
                    </div>
                  );
                })}
                {Object.keys(state.plugboard).length === 0 && (
                  <>
                    <div className="flex items-center gap-2 border border-[#333] p-2 rounded border-dashed justify-center"><span className="text-[#444] italic">Socket A</span></div>
                    <div className="flex items-center gap-2 border border-[#333] p-2 rounded border-dashed justify-center"><span className="text-[#444] italic">Socket B</span></div>
                    <div className="flex items-center gap-2 border border-[#333] p-2 rounded border-dashed justify-center"><span className="text-[#444] italic">Socket C</span></div>
                    <div className="flex items-center gap-2 border border-[#333] p-2 rounded border-dashed justify-center"><span className="text-[#444] italic">Socket D</span></div>
                  </>
                )}
              </div>

              {/* ENCRYPTED MESSAGE OUTPUT */}
              <div className="mt-auto flex flex-col gap-2 shrink-0">
                <div className="text-[#d4c3b5] text-xs uppercase font-bold tracking-widest mb-1 flex justify-between">
                  <span>Message Output</span>
                </div>
                <div className="bg-[#111] rounded border border-[#333] p-3 font-mono text-[#d4c3b5] break-all text-xs leading-relaxed shadow-inner min-h-[80px] max-h-[150px] overflow-auto custom-scrollbar border-l-4 border-l-[#ffcc00]">
                  {formattedOutput || <span className="text-[#444] italic">...</span>}
                </div>
                <button 
                  onClick={resetMachine}
                  className="w-full mt-4 bg-[#3d3d3d] text-white text-[10px] uppercase font-bold py-3 rounded border-b-4 border-[#222] active:translate-y-1 active:border-b-0 hover:bg-[#4a4a4a] transition-all"
                >
                  Clear Current String
                </button>
              </div>
            </div>

            {/* Historical Context */}
            <div className="h-32 bg-[#2a221b] border-2 border-[#1a1410] rounded-lg p-5 flex flex-col justify-center gap-2 shadow-lg shrink-0">
              <div className="text-[9px] text-[#8c786a] uppercase font-bold tracking-widest">Historical Context</div>
              <p className="text-[11px] text-[#d4c3b5] italic opacity-60 leading-relaxed">
                The M3 variant was used primarily by the German Wehrmacht and Luftwaffe. Its security relied on 150 trillion possible configurations.
              </p>
            </div>

          </div> {/* End right 1/3 area */}

        </div>

        {/* BOTTOM TURING BOMBE PANEL */}
        <div className="border-t-4 border-[#1a1410] bg-[#1f1a16] p-4 lg:p-6 shrink-0 flex flex-col gap-4">
            <div className="flex items-center gap-3">
                <div className="w-3 h-3 bg-[#ffcc00] rounded-full animate-pulse shadow-[0_0_8px_#ffcc00]"></div>
                <h2 className="text-[#d4c3b5] font-serif italic text-lg tracking-widest uppercase">Turing Bombe Assistant</h2>
                <span className="text-[9px] bg-[#332b24] px-2 py-1 rounded text-[#8c786a] uppercase font-bold tracking-widest ml-4 hidden sm:block">Automated Decryption Simulator</span>
            </div>
            
            <div className="flex flex-col md:flex-row gap-6">
                <div className="flex-1 flex flex-col gap-3">
                    <p className="text-xs text-[#8c786a]">The Bombe uses a Known Plaintext Attack (a &quot;Crib&quot;). To crack the message, guess a word that appears in the plaintext.</p>
                    <div className="flex items-end gap-4 w-full">
                        <div className="flex-1">
                            <label className="block text-[10px] uppercase text-[#d4c3b5] opacity-70 mb-1 font-bold tracking-wider">Crib (Known Phrase)</label>
                            <input 
                                type="text" 
                                placeholder="e.g. WETTER" 
                                value={bombeCrib}
                                onChange={(e) => setBombeCrib(e.target.value)}
                                className="bg-[#111] border border-[#444] rounded px-3 py-2 w-full text-[#ffcc00] uppercase font-mono text-sm focus:outline-none focus:border-[#ffaa00]"
                                disabled={bombeStatus === 'running'}
                            />
                        </div>
                        <button 
                            onClick={runBombe}
                            disabled={!bombeCrib || !outputText || bombeStatus === 'running'}
                            className="bg-[#ff4400] text-[#1a1410] px-6 py-2 rounded font-bold uppercase tracking-widest text-xs hover:bg-[#ff6600] disabled:opacity-50 disabled:cursor-not-allowed transition-colors h-[38px] shadow-[0_0_10px_rgba(255,68,0,0.5)]"
                        >
                            {bombeStatus === 'running' ? 'Scanning...' : 'Run Bombe'}
                        </button>
                    </div>
                </div>

                <div className="flex-1 bg-[#111] border-2 border-[#1a1410] rounded p-4 font-mono text-xs flex flex-col justify-center min-h-[100px] shadow-inner relative overflow-hidden">
                    {bombeStatus === 'idle' && (
                        <div className="text-[#555] flex flex-col items-center text-center">
                            <span>Awaiting Crib & Ciphertext</span>
                            <span className="text-[10px] mt-1">Ready to search 17,576 rotor permutations.</span>
                        </div>
                    )}
                    
                    {bombeStatus === 'running' && (
                        <div className="flex flex-col gap-2 z-10">
                            <span className="text-[#ffcc00] animate-pulse">Running mechanical permutation search...</span>
                            <div className="w-full bg-[#222] h-2 rounded overflow-hidden">
                                <div className="bg-[#ffcc00] h-full transition-all duration-75" style={{width: `${bombeProgress}%`}}></div>
                            </div>
                            <span className="text-[#888] text-[10px]">Testing initial rotor positions.</span>
                        </div>
                    )}

                    {bombeStatus === 'found' && bombeResult && (
                        <div className="flex flex-col gap-1 z-10 animate-fade-in">
                            <div className="text-[#55ff55] font-bold">✓ CRIB MATCH FOUND</div>
                            <div className="text-[#d4c3b5]">Settings: Rotor Starting Postions [{bombeResult.r1} {bombeResult.r2} {bombeResult.r3}]</div>
                            <div className="text-[#ffcc00] mt-2 break-all border-l-2 border-[#ffcc00] pl-2">{bombeResult.plaintext}</div>
                        </div>
                    )}

                    {bombeStatus === 'failed' && (
                        <div className="text-[#ff4400] font-bold z-10 flex flex-col">
                            <span>✕ NO MATCH FOUND</span>
                            <span className="text-[#888] font-normal mt-1">Crib does not match any valid output for the current plugboard/ring/rotor-type settings. Check your phrase.</span>
                        </div>
                    )}

                    {/* Simulated Rotors visual bg */}
                    {bombeStatus === 'running' && (
                        <div className="absolute right-0 top-0 bottom-0 flex opacity-10 pointer-events-none">
                            <div className="w-16 bg-[repeating-linear-gradient(0deg,transparent,transparent_10px,#333_10px,#333_20px)] animate-[spin_0.2s_linear_infinite]"></div>
                            <div className="w-16 bg-[repeating-linear-gradient(0deg,transparent,transparent_10px,#333_10px,#333_20px)] animate-[spin_0.8s_linear_infinite]"></div>
                            <div className="w-16 bg-[repeating-linear-gradient(0deg,transparent,transparent_10px,#333_10px,#333_20px)] animate-[spin_2s_linear_infinite]"></div>
                        </div>
                    )}
                </div>
            </div>
        </div>

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 8px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(0,0,0,0.2); 
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #292524; 
          border-radius: 4px;
          border: 2px solid #111;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #44403c; 
        }
      `}} />
    </div>
  );
}