export enum RegisterType {
    READ_ONLY_INT = 'READ_ONLY_INT',
    WRITE_ONLY_INT = 'WRITE_ONLY_INT',
    WRITE_ONLY_FLOAT_X10 = 'WRITE_ONLY_FLOAT_X10', // Voltage Set
    WRITE_ONLY_FLOAT_CURR = 'WRITE_ONLY_FLOAT_CURR', // Current Set (Special Formula)
}

export interface RegisterDefinition {
    id: number;
    name: string;
    type: RegisterType;
    unit?: string;
    description: string;
    // For decoding, we might need custom scaling
    scaleRead?: number; 
}

export interface CanFrame {
    id: number;
    data: Uint8Array; // 8 bytes
}

export interface DecodedFrame {
    protocolCode: number;
    dstGroup: number;
    dstSub: number;
    srcGroup: number;
    srcSub: number;
    msgType: number;
    error: number;
    msgId: number; // The register
    rawPayloadHex: string;
    decodedValue: string | number;
    isError: boolean;
    errorDescription?: string;
}

// Sinexcel Protocol Constants
export const PROTOCOL_CODE_DEFAULT = 0x60; 
export const MONITOR_PROTOCOL_CODE = 0x18; // Used for online info broadcasting
export const BROADCAST_GROUP = 31; // 0x1F
export const BROADCAST_SUB = 0;

export const MSG_TYPE_QUERY = 0x50;
export const MSG_TYPE_QUERY_REPLY = 0x41;
export const MSG_TYPE_SET = 0x03;
export const MSG_TYPE_SET_REPLY = 0x43;

// Register Map
export const REGISTERS: Record<number, RegisterDefinition> = {
    // Setting Commands (0x03)
    0x0021: { id: 0x0021, name: "Set Output Voltage", type: RegisterType.WRITE_ONLY_FLOAT_X10, unit: "V", description: "Set target voltage (x10)" },
    0x0022: { id: 0x0022, name: "Set Output Current", type: RegisterType.WRITE_ONLY_FLOAT_CURR, unit: "A", description: "Set current limit (Ref 20A)" },
    0x0230: { id: 0x0230, name: "Module ON/OFF (1-31)", type: RegisterType.WRITE_ONLY_INT, description: "Bitmap for modules 1-31 (1=ON)" },
    0x0233: { id: 0x0233, name: "Set High/Low Voltage Mode", type: RegisterType.WRITE_ONLY_INT, description: "0x5555=Low, 0xAAAA=High" },
    0x001A: { id: 0x001A, name: "Modify Group Number", type: RegisterType.WRITE_ONLY_INT, description: "Set new group number" },

    // Query / Response IDs
    0x0202: { id: 0x0202, name: "Comprehensive Query / Status", type: RegisterType.READ_ONLY_INT, description: "Query: Send 0. Reply: Status Flags" },
    0x0203: { id: 0x0203, name: "DC Status / Fault 2", type: RegisterType.READ_ONLY_INT, description: "Reply: DC Faults" },
    0x0204: { id: 0x0204, name: "AC Status / Fault 2", type: RegisterType.READ_ONLY_INT, description: "Reply: AC Faults" },
    0x0205: { id: 0x0205, name: "Read Output Voltage", type: RegisterType.READ_ONLY_INT, unit: "V", description: "Reply: Actual Voltage", scaleRead: 0.1 },
    0x0206: { id: 0x0206, name: "Read Output Current", type: RegisterType.READ_ONLY_INT, unit: "A", description: "Reply: Actual Current", scaleRead: 0.01 },
    0x020A: { id: 0x020A, name: "Version Info", type: RegisterType.READ_ONLY_INT, description: "Reply: AC/DC Versions" },
};

// Error Codes
export const ERROR_CODES: Record<number, string> = {
    0xF0: "Normal",
    0xF1: "Invalid Node Address",
    0xF2: "Invalid Command",
    0xF3: "Data Verification Error",
    0xF4: "Address Identifying"
};