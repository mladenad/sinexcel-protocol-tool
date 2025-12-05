import React, { useState, useMemo } from 'react';
import { 
    CanFrame, 
    REGISTERS, 
    DecodedFrame,
} from './types';
import { CanProtocolService } from './services/canProtocolService';
import { ByteGrid } from './components/ByteGrid';

const App: React.FC = () => {
    // --- State: Command Generator ---
    const [sourceGroup, setSourceGroup] = useState<number>(0);
    const [sourceSub, setSourceSub] = useState<number>(0);
    const [targetGroup, setTargetGroup] = useState<number>(1);
    const [targetSub, setTargetSub] = useState<number>(0); // 0 = Broadcast in group
    const [selectedRegId, setSelectedRegId] = useState<string>("0x0021");
    const [inputValue, setInputValue] = useState<string>("0");

    // --- State: Decoder ---
    const [rawHexInput, setRawHexInput] = useState<string>("");
    const [decodedResult, setDecodedResult] = useState<DecodedFrame | null>(null);
    const [decodeError, setDecodeError] = useState<string | null>(null);

    // --- Memo: Optimize Register Options ---
    const registerOptions = useMemo(() => {
        return Object.values(REGISTERS).map(reg => ({
            label: `[0x${reg.id.toString(16).padStart(4, '0').toUpperCase()}] ${reg.name}`,
            value: `0x${reg.id.toString(16).padStart(4, '0')}`,
            type: reg.type,
            unit: reg.unit,
            id: reg.id
        }));
    }, []);

    // --- Memo: Derived State for Generated Frame ---
    // Replaces useEffect to prevent extra render cycles and race conditions
    const generatedFrame: CanFrame | null = useMemo(() => {
        const regIdInt = parseInt(selectedRegId, 16);
        const register = REGISTERS[regIdInt];
        
        if (!register) return null;

        let numValue = 0;
        const cleanInput = inputValue.trim();

        if (cleanInput.toLowerCase().startsWith("0x")) {
             numValue = parseInt(cleanInput, 16);
        } else {
             numValue = parseFloat(cleanInput);
        }

        if (isNaN(numValue)) numValue = 0;
        
        // Clamp inputs for safety
        const safeSourceGroup = Math.min(31, Math.max(0, sourceGroup || 0));
        const safeSourceSub = Math.min(63, Math.max(0, sourceSub || 0));
        const safeTargetGroup = Math.min(31, Math.max(0, targetGroup || 0));
        const safeTargetSub = Math.min(63, Math.max(0, targetSub || 0));

        const id = CanProtocolService.buildFrameId(safeTargetGroup, safeTargetSub, safeSourceGroup, safeSourceSub);
        const data = CanProtocolService.buildDataPayload(regIdInt, numValue, register.type);

        return { id, data };
    }, [sourceGroup, sourceSub, targetGroup, targetSub, selectedRegId, inputValue]);

    // --- Handler: Decode Raw Hex ---
    const handleDecode = () => {
        setDecodeError(null);
        setDecodedResult(null);

        // Normalize: Remove spaces, newlines, and '0x' prefixes
        const clean = rawHexInput.replace(/[\s\n\r]+/g, '').replace(/0x/gi, '');
        
        try {
            // Basic validation for Sinexcel Protocol (Extended ID 8 chars + 8 bytes Data 16 chars = 24 chars)
            if (clean.length < 24) {
                throw new Error("Input too short. Expected 8-char ID + 16-char Data.");
            }

            const idHex = clean.substring(0, 8); 
            const dataHex = clean.substring(8, 24);

            const id = parseInt(idHex, 16);
            if (isNaN(id)) throw new Error("Invalid CAN ID Hex.");

            const dataMatch = dataHex.match(/.{1,2}/g);
            if (!dataMatch || dataMatch.length !== 8) {
                throw new Error("Invalid Data payload length. Expected 8 bytes.");
            }

            const dataBytes = new Uint8Array(dataMatch.map(byte => parseInt(byte, 16)));
            const decoded = CanProtocolService.decodeFrame(id, dataBytes);
            
            setDecodedResult(decoded);
        } catch (e) {
            setDecodeError((e as Error).message);
        }
    };

    const selectedRegisterInfo = REGISTERS[parseInt(selectedRegId, 16)];

    return (
        <div className="min-h-screen p-6 font-sans selection:bg-accent selection:text-white flex flex-col bg-industrial-900 text-gray-200">
            <header className="mb-6 border-b border-industrial-700 pb-4">
                <div className="flex justify-between items-end">
                    <div>
                        <h1 className="text-3xl font-bold text-white tracking-tight">
                            <span className="text-green-500">Sinexcel</span> Protocol Tool
                        </h1>
                        <p className="text-industrial-500 mt-2 text-sm">
                            V2.6 EV Charger Module CAN Interface
                        </p>
                    </div>
                </div>
            </header>

            <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* --- Left Column: Command Generator --- */}
                <section className="bg-industrial-800 rounded-xl border border-industrial-700 p-6 shadow-xl">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-semibold text-gray-200 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-green-500"></div>
                            Command Generator
                        </h2>
                        <span className="text-xs font-mono bg-industrial-900 px-2 py-1 rounded text-industrial-500">HOST → MODULE</span>
                    </div>

                    <div className="space-y-6">
                        {/* Source Address */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="sourceGroup" className="block text-xs font-mono text-industrial-500 uppercase mb-2">Source Group (0-31)</label>
                                <input 
                                    id="sourceGroup"
                                    type="number" 
                                    min="0" 
                                    max="31" 
                                    value={sourceGroup}
                                    onChange={(e) => setSourceGroup(parseInt(e.target.value))}
                                    className="w-full bg-industrial-900 border border-industrial-600 rounded p-2 font-mono focus:border-green-500 outline-none transition-colors"
                                />
                            </div>
                            <div>
                                <label htmlFor="sourceSub" className="block text-xs font-mono text-industrial-500 uppercase mb-2">Source SubAddr (0-63)</label>
                                <input 
                                    id="sourceSub"
                                    type="number" 
                                    min="0" 
                                    max="63" 
                                    value={sourceSub}
                                    onChange={(e) => setSourceSub(parseInt(e.target.value))}
                                    className="w-full bg-industrial-900 border border-industrial-600 rounded p-2 font-mono focus:border-green-500 outline-none transition-colors"
                                />
                            </div>
                        </div>

                        {/* Target Address */}
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label htmlFor="targetGroup" className="block text-xs font-mono text-industrial-500 uppercase mb-2">Target Group (0-31)</label>
                                <input 
                                    id="targetGroup"
                                    type="number" 
                                    min="0" 
                                    max="31" 
                                    value={targetGroup}
                                    onChange={(e) => setTargetGroup(parseInt(e.target.value))}
                                    className="w-full bg-industrial-900 border border-industrial-600 rounded p-2 font-mono focus:border-green-500 outline-none transition-colors"
                                />
                            </div>
                            <div className="relative">
                                <label htmlFor="targetSub" className="block text-xs font-mono text-industrial-500 uppercase mb-2">Target SubAddr (0-63)</label>
                                <input 
                                    id="targetSub"
                                    type="number" 
                                    min="0" 
                                    max="63" 
                                    value={targetSub}
                                    onChange={(e) => setTargetSub(parseInt(e.target.value))}
                                    className="w-full bg-industrial-900 border border-industrial-600 rounded p-2 font-mono focus:border-green-500 outline-none transition-colors"
                                />
                                {targetSub === 0 && <span className="text-[10px] text-green-500 absolute top-full left-0 mt-1">Broadcast (All Modules)</span>}
                            </div>
                        </div>

                        {/* Register Selection */}
                        <div>
                            <label htmlFor="regSelect" className="block text-xs font-mono text-industrial-500 uppercase mb-2">Message ID / Register</label>
                            <select 
                                id="regSelect"
                                value={selectedRegId}
                                onChange={(e) => {
                                    setSelectedRegId(e.target.value);
                                    setInputValue("0"); 
                                }}
                                className="w-full bg-industrial-900 border border-industrial-600 rounded p-2 font-mono text-sm focus:border-green-500 outline-none appearance-none cursor-pointer transition-colors"
                            >
                                <optgroup label="Controls (0x03)">
                                    {registerOptions.filter(r => (r.type as string).includes('WRITE')).map(r => (
                                        <option key={r.value} value={r.value}>{r.label}</option>
                                    ))}
                                </optgroup>
                                <optgroup label="Queries (0x50)">
                                    {registerOptions.filter(r => (r.type as string).includes('READ')).map(r => (
                                        <option key={r.value} value={r.value}>{r.label}</option>
                                    ))}
                                </optgroup>
                            </select>
                        </div>

                        {/* Value Input */}
                        <div className={`transition-opacity duration-200 ${selectedRegId === "0x0202" ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
                            <label htmlFor="payloadVal" className="block text-xs font-mono text-industrial-500 uppercase mb-2">
                                Data Payload Value {selectedRegisterInfo?.unit ? `(${selectedRegisterInfo.unit})` : ''}
                            </label>
                            <input 
                                id="payloadVal"
                                type="text"
                                value={inputValue}
                                onChange={(e) => setInputValue(e.target.value)}
                                placeholder={selectedRegisterInfo?.unit ? "e.g. 700.5" : "e.g. 0x01"}
                                className="w-full bg-industrial-900 border border-industrial-600 rounded p-2 font-mono focus:border-green-500 outline-none transition-colors"
                            />
                            {selectedRegId === "0x0202" && (
                                <p className="text-[10px] text-green-500 mt-1">* Query sends fixed 0 payload</p>
                            )}
                        </div>

                        {/* Generated Frame Output */}
                        {generatedFrame && (
                            <div className="bg-industrial-900 rounded-lg p-4 border border-industrial-700 mt-8">
                                <div className="flex justify-between items-end mb-4">
                                    <span className="text-xs text-green-500 font-bold uppercase tracking-wider">Generated CAN Frame</span>
                                    <span className="text-xs font-mono text-gray-500">Ext ID (29-bit)</span>
                                </div>
                                
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                                    <div className="p-2 bg-black bg-opacity-20 rounded border border-industrial-800">
                                        <div className="text-[10px] text-gray-500 uppercase">ID (Hex)</div>
                                        <div className="font-mono text-xl text-yellow-500">0x{generatedFrame.id.toString(16).toUpperCase().padStart(8,'0')}</div>
                                    </div>
                                    <div className="col-span-2 p-2 bg-black bg-opacity-20 rounded border border-industrial-800">
                                        <div className="text-[10px] text-gray-500 uppercase">Data (8 Bytes)</div>
                                        <div className="font-mono text-xl text-green-400 break-all">
                                            {Array.from(generatedFrame.data).map(b => b.toString(16).padStart(2,'0').toUpperCase()).join(' ')}
                                        </div>
                                    </div>
                                </div>

                                <ByteGrid data={generatedFrame.data} label="Payload Map: [Type] [Err] [MsgID_H] [MsgID_L] [D3] [D2] [D1] [D0]" />
                            </div>
                        )}
                    </div>
                </section>

                {/* --- Right Column: Frame Decoder --- */}
                <section className="bg-industrial-800 rounded-xl border border-industrial-700 p-6 shadow-xl">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-xl font-semibold text-gray-200 flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-blue-500"></div>
                            Frame Decoder
                        </h2>
                        <span className="text-xs font-mono bg-industrial-900 px-2 py-1 rounded text-industrial-500">ANY → ANY</span>
                    </div>

                    <div className="space-y-6">
                        <div className="space-y-2">
                            <div className="flex justify-between">
                                <label htmlFor="hexInput" className="text-xs font-mono text-industrial-500 uppercase">Paste CAN Frame (ID + Data)</label>
                                <button 
                                    onClick={() => setRawHexInput("1581A002 F0000001442F0000")} 
                                    className="text-[10px] text-blue-400 hover:text-blue-300 hover:underline cursor-pointer"
                                >
                                    Load Example
                                </button>
                            </div>
                            <textarea 
                                id="hexInput"
                                value={rawHexInput}
                                onChange={(e) => setRawHexInput(e.target.value)}
                                placeholder="Format: ID (8 chars) Data (16 chars)&#10;Example: 181F001C 03F0002100001194"
                                className="w-full h-24 bg-industrial-900 border border-industrial-600 rounded p-3 font-mono text-sm focus:border-blue-500 outline-none resize-none transition-colors"
                            />
                            {decodeError && (
                                <div className="text-xs text-red-400 bg-red-900/20 p-2 rounded border border-red-900/50">
                                    Error: {decodeError}
                                </div>
                            )}
                            <button 
                                onClick={handleDecode}
                                className="w-full bg-industrial-700 hover:bg-industrial-600 text-white font-semibold py-2 rounded transition-colors shadow-lg active:scale-[0.98]"
                            >
                                Decode Frame
                            </button>
                        </div>

                        {decodedResult && (
                            <div className="bg-industrial-900 rounded-lg p-4 border border-industrial-700 animate-fade-in">
                                <div className="mb-4 pb-2 border-b border-industrial-700 flex justify-between items-center">
                                    <span className="text-xs text-blue-400 font-bold uppercase tracking-wider">Decoded Packet</span>
                                    {decodedResult.isError && <span className="text-xs bg-red-900 text-red-200 px-2 py-0.5 rounded">Protocol Error</span>}
                                </div>

                                {/* Address Routing Info */}
                                <div className="grid grid-cols-2 gap-2 mb-4 p-2 bg-black bg-opacity-20 rounded font-mono text-xs border border-industrial-800">
                                    <div className="flex flex-col">
                                        <span className="text-gray-500 uppercase">Source</span>
                                        <span className="text-white">Group {decodedResult.srcGroup} / Sub {decodedResult.srcSub}</span>
                                    </div>
                                    <div className="flex flex-col text-right">
                                        <span className="text-gray-500 uppercase">Destination</span>
                                        <span className="text-white">Group {decodedResult.dstGroup} / Sub {decodedResult.dstSub}</span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                                    <div>
                                        <span className="block text-xs text-gray-500 uppercase">Message Type</span>
                                        <span className="font-mono text-gray-300">0x{decodedResult.msgType.toString(16).toUpperCase().padStart(2,'0')}</span>
                                    </div>
                                    <div>
                                        <span className="block text-xs text-gray-500 uppercase">Register ID</span>
                                        <span className="font-mono text-green-400">
                                            0x{decodedResult.msgId.toString(16).padStart(4,'0').toUpperCase()}
                                        </span>
                                        <div className="text-xs text-gray-400 truncate mt-0.5" title={REGISTERS[decodedResult.msgId]?.name}>
                                            {REGISTERS[decodedResult.msgId]?.name || "Unknown Register"}
                                        </div>
                                    </div>
                                    <div className="col-span-2 bg-industrial-800 p-3 rounded border border-industrial-700">
                                        <span className="block text-xs text-gray-500 uppercase mb-1">Decoded Value</span>
                                        <span className="font-mono text-lg text-white font-bold">
                                            {decodedResult.decodedValue} 
                                            <span className="text-xs text-gray-500 ml-1 font-normal">
                                                {REGISTERS[decodedResult.msgId]?.unit}
                                            </span>
                                        </span>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </section>
            </main>

            <footer className="mt-12 text-industrial-500 text-xs">
                <div className="bg-industrial-800 p-4 rounded-lg border border-industrial-700">
                    <h3 className="font-bold mb-2 uppercase tracking-wide text-gray-400">Sinexcel Specs Quick Ref</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                            <span className="block text-gray-500">Baud Rate</span>
                            <span className="text-gray-300">125 kbps</span>
                        </div>
                        <div>
                            <span className="block text-gray-500">ID Format</span>
                            <span className="text-gray-300">29-bit Extended</span>
                        </div>
                        <div>
                            <span className="block text-gray-500">Endianness</span>
                            <span className="text-gray-300">Big Endian</span>
                        </div>
                        <div>
                            <span className="block text-gray-500">Protocol Code</span>
                            <span className="text-gray-300">0x60</span>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
};

export default App;