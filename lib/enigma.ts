export const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const ROTORS: Record<string, { wiring: string; notch: string }> = {
  I: { wiring: 'EKMFLGDQVZNTOWYHXUSPAIBRCJ', notch: 'Q' },
  II: { wiring: 'AJDKSIRUXBLHWTMCQGZNPYFVOE', notch: 'E' },
  III: { wiring: 'BDFHJLCPRTXVZNYEIWGAKMUSQO', notch: 'V' },
  IV: { wiring: 'ESOVPZJAYQUIRHXLNFTGKDCMWB', notch: 'J' },
  V: { wiring: 'VZBRGITYUPSDNHLXAWMJQOFECK', notch: 'Z' },
};

export const REFLECTORS: Record<string, string> = {
  B: 'YRUHQSLDPXNGOKMIEBFZCWVJAT',
  C: 'FVPJIAOYEDRZXWGCTKUQSBNMHL',
};

// Map A-Z to 0-25
export const ord = (char: string): number => ALPHABET.indexOf(char.toUpperCase());
// Map 0-25 to A-Z
export const chr = (num: number): string => ALPHABET[(num + 26) % 26];

export interface TraceStep {
  stage: string;
  char: string;
}

export interface EnigmaState {
  r1_type: string;
  r2_type: string;
  r3_type: string;
  r1_pos: number; // Left (Slow)
  r2_pos: number; // Middle
  r3_pos: number; // Right (Fast)
  r1_ring: number;
  r2_ring: number;
  r3_ring: number;
  reflector: string;
  plugboard: Record<string, string>;
}

export interface ProcessingResult {
  char: string;
  trace: TraceStep[];
  newState: EnigmaState;
}

// Forward pass through a single rotor
const forwardRotor = (char: string, type: string, pos: number, ring: number): string => {
  const signal = ord(char);
  const offset = pos - ring;
  const inIndex = (signal + offset + 26) % 26;
  const mappedChar = ROTORS[type].wiring[inIndex];
  const outIndex = (ord(mappedChar) - offset + 26) % 26;
  return chr(outIndex);
};

// Backward pass through a single rotor
const backwardRotor = (char: string, type: string, pos: number, ring: number): string => {
  const signal = ord(char);
  const offset = pos - ring;
  const inIndex = (signal + offset + 26) % 26;
  const inChar = chr(inIndex);
  const mappedIndex = ROTORS[type].wiring.indexOf(inChar);
  const outIndex = (mappedIndex - offset + 26) % 26;
  return chr(outIndex);
};

const applyPlugboard = (char: string, plugboard: Record<string, string>): string => {
  return plugboard[char] || char;
};

export const processChar = (char: string, state: EnigmaState): ProcessingResult => {
  let { r1_pos, r2_pos, r3_pos } = state;
  let current = char.toUpperCase();
  const trace: TraceStep[] = [{ stage: 'Input', char: current }];

  if (ALPHABET.indexOf(current) === -1) {
    return { char: current, trace, newState: state };
  }

  // --- 1. Stepping Mechanism ---
  let stepMid = false;
  let stepLeft = false;

  // Check if rotors are at notches BEFORE stepping
  if (chr(r3_pos) === ROTORS[state.r3_type].notch) {
    stepMid = true;
  }
  if (chr(r2_pos) === ROTORS[state.r2_type].notch) {
    stepMid = true;
    stepLeft = true;
  }

  // Apply stepping
  if (stepLeft) r1_pos = (r1_pos + 1) % 26;
  if (stepMid) r2_pos = (r2_pos + 1) % 26;
  r3_pos = (r3_pos + 1) % 26; // Right/Fast rotor ALWAYS steps

  // --- 2. Signal Routing ---

  // Plugboard in
  current = applyPlugboard(current, state.plugboard);
  trace.push({ stage: 'Plugboard In', char: current });

  // Entry Wheel (ETW)
  trace.push({ stage: 'Entry Wheel Fwd', char: current });

  // Right Rotor (Forward)
  current = forwardRotor(current, state.r3_type, r3_pos, state.r3_ring);
  trace.push({ stage: 'Rotor 3 (Right) Fwd', char: current });

  // Middle Rotor (Forward)
  current = forwardRotor(current, state.r2_type, r2_pos, state.r2_ring);
  trace.push({ stage: 'Rotor 2 (Mid) Fwd', char: current });

  // Left Rotor (Forward)
  current = forwardRotor(current, state.r1_type, r1_pos, state.r1_ring);
  trace.push({ stage: 'Rotor 1 (Left) Fwd', char: current });

  // Reflector
  current = REFLECTORS[state.reflector][ord(current)];
  trace.push({ stage: `Reflector ${state.reflector}`, char: current });

  // Left Rotor (Backward)
  current = backwardRotor(current, state.r1_type, r1_pos, state.r1_ring);
  trace.push({ stage: 'Rotor 1 (Left) Bwd', char: current });

  // Middle Rotor (Backward)
  current = backwardRotor(current, state.r2_type, r2_pos, state.r2_ring);
  trace.push({ stage: 'Rotor 2 (Mid) Bwd', char: current });

  // Right Rotor (Backward)
  current = backwardRotor(current, state.r3_type, r3_pos, state.r3_ring);
  trace.push({ stage: 'Rotor 3 (Right) Bwd', char: current });

  // Entry Wheel (ETW)
  trace.push({ stage: 'Entry Wheel Bwd', char: current });

  // Plugboard out
  current = applyPlugboard(current, state.plugboard);
  trace.push({ stage: 'Plugboard Out', char: current });

  return {
    char: current,
    trace,
    newState: {
      ...state,
      r1_pos,
      r2_pos,
      r3_pos,
    },
  };
};

export const fastProcessString = (text: string, state: EnigmaState): string => {
  let { r1_pos, r2_pos, r3_pos } = state;
  let outStr = '';

  for (let i = 0; i < text.length; i++) {
    let char = text[i].toUpperCase();
    if (ALPHABET.indexOf(char) === -1) {
      outStr += char;
      continue;
    }

    // Stepping
    let stepMid = false;
    let stepLeft = false;

    if (chr(r3_pos) === ROTORS[state.r3_type].notch) {
      stepMid = true;
    }
    if (chr(r2_pos) === ROTORS[state.r2_type].notch) {
      stepMid = true;
      stepLeft = true;
    }

    if (stepLeft) r1_pos = (r1_pos + 1) % 26;
    if (stepMid) r2_pos = (r2_pos + 1) % 26;
    r3_pos = (r3_pos + 1) % 26;

    // Signal Routing
    char = applyPlugboard(char, state.plugboard);
    char = forwardRotor(char, state.r3_type, r3_pos, state.r3_ring);
    char = forwardRotor(char, state.r2_type, r2_pos, state.r2_ring);
    char = forwardRotor(char, state.r1_type, r1_pos, state.r1_ring);
    char = REFLECTORS[state.reflector][ord(char)];
    char = backwardRotor(char, state.r1_type, r1_pos, state.r1_ring);
    char = backwardRotor(char, state.r2_type, r2_pos, state.r2_ring);
    char = backwardRotor(char, state.r3_type, r3_pos, state.r3_ring);
    char = applyPlugboard(char, state.plugboard);

    outStr += char;
  }
  return outStr;
};